// uniffi proc-macro scaffolding (no UDL file).
uniffi::setup_scaffolding!();

mod channel;
mod connection;
mod error;

pub use error::SSHError;

use once_cell::sync::Lazy;
use std::sync::{Arc, Mutex};
use tokio::runtime::Runtime;
use tokio::sync::mpsc;
use tokio::time::Duration;

static RT: Lazy<Runtime> = Lazy::new(|| {
    tokio::runtime::Builder::new_multi_thread()
        .worker_threads(4)
        .thread_name("bassh-ssh")
        .enable_all()
        .build()
        .expect("Failed to build Tokio runtime")
});

// ── SSHClient ─────────────────────────────────────────────────────────────

#[derive(uniffi::Object)]
pub struct SSHClient {
    username: String,
    conn: Mutex<Option<connection::Connection>>,
    cmd_tx: Mutex<Option<mpsc::Sender<channel::ChannelCmd>>>,
    /// Receives SSH output chunks produced by the channel I/O loop.
    output_rx: Mutex<Option<mpsc::Receiver<Vec<u8>>>>,
}

#[uniffi::export]
impl SSHClient {
    #[uniffi::constructor]
    pub fn new(host: String, port: u16, username: String) -> Result<Arc<Self>, SSHError> {
        let conn = RT.block_on(connection::Connection::connect(&host, port, username.clone()))?;
        Ok(Arc::new(Self {
            username,
            conn: Mutex::new(Some(conn)),
            cmd_tx: Mutex::new(None),
            output_rx: Mutex::new(None),
        }))
    }

    pub fn authenticate_password(&self, password: String) -> Result<(), SSHError> {
        let mut guard = self.conn.lock().unwrap();
        let conn = guard.as_mut()
            .ok_or_else(|| SSHError::Disconnected("no connection".into()))?;
        RT.block_on(conn.auth_password(&password))
    }

    pub fn authenticate_key(&self, pem: String, passphrase: Option<String>) -> Result<(), SSHError> {
        let mut guard = self.conn.lock().unwrap();
        let conn = guard.as_mut()
            .ok_or_else(|| SSHError::Disconnected("no connection".into()))?;
        RT.block_on(conn.auth_key(&pem, passphrase.as_deref()))
    }

    /// Allocate a PTY, start a shell, and begin streaming output into an
    /// internal queue that Swift drains by calling `read_output`.
    pub fn open_shell(&self, cols: u16, rows: u16) -> Result<(), SSHError> {
        let mut guard = self.conn.lock().unwrap();
        let conn = guard.as_mut()
            .ok_or_else(|| SSHError::Disconnected("no connection".into()))?;
        let channel_obj = RT.block_on(conn.open_pty_shell(cols, rows))?;

        let (out_tx, out_rx) = mpsc::channel::<Vec<u8>>(256);
        let _runtime_guard = RT.enter();
        let cmd_tx = channel::spawn_io_loop(channel_obj, out_tx);

        *self.cmd_tx.lock().unwrap() = Some(cmd_tx);
        *self.output_rx.lock().unwrap() = Some(out_rx);
        Ok(())
    }

    /// Non-blocking poll: returns the next chunk of SSH output, or `None`.
    /// Swift calls this in a tight loop on a background thread to drain output.
    pub fn read_output(&self) -> Option<Vec<u8>> {
        self.output_rx.lock().unwrap()
            .as_mut()
            .and_then(|rx| rx.try_recv().ok())
    }

    /// Blocking poll with a timeout (milliseconds). Returns `None` on timeout.
    /// Use this instead of `read_output` when you want to avoid busy-waiting.
    pub fn wait_for_output(&self, timeout_ms: u64) -> Option<Vec<u8>> {
        RT.block_on(async {
            let mut guard = self.output_rx.lock().unwrap();
            if let Some(rx) = guard.as_mut() {
                tokio::time::timeout(Duration::from_millis(timeout_ms), rx.recv())
                    .await
                    .ok()
                    .flatten()
            } else {
                None
            }
        })
    }

    pub fn write_stdin(&self, data: Vec<u8>) -> Result<(), SSHError> {
        if let Some(tx) = self.cmd_tx.lock().unwrap().as_ref() {
            tx.try_send(channel::ChannelCmd::Write(data))
                .map_err(|e| SSHError::ChannelError(e.to_string()))?;
        }
        Ok(())
    }

    pub fn resize_pty(&self, cols: u16, rows: u16) {
        if let Some(tx) = self.cmd_tx.lock().unwrap().as_ref() {
            let _ = tx.try_send(channel::ChannelCmd::Resize {
                cols: cols as u32,
                rows: rows as u32,
            });
        }
    }

    pub fn disconnect(&self) {
        if let Some(tx) = self.cmd_tx.lock().unwrap().take() {
            let _ = tx.try_send(channel::ChannelCmd::Disconnect);
        }
        self.conn.lock().unwrap().take();
        self.output_rx.lock().unwrap().take();
    }

    pub fn server_fingerprint(&self) -> String {
        self.conn.lock().unwrap()
            .as_ref()
            .map(|c| c.server_fingerprint())
            .unwrap_or_default()
    }
}
