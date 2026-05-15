uniffi::include_scaffolding!("ssh_core");

mod channel;
mod connection;
mod error;

pub use error::SSHError;

use once_cell::sync::Lazy;
use std::sync::{Arc, Mutex};
use tokio::runtime::Runtime;
use tokio::sync::mpsc;

// Single tokio runtime shared across all SSH connections.
static RT: Lazy<Runtime> = Lazy::new(|| {
    tokio::runtime::Builder::new_multi_thread()
        .worker_threads(4)
        .thread_name("bassh-ssh")
        .enable_all()
        .build()
        .expect("Failed to build Tokio runtime")
});

// -- uniffi callback trait (implemented in Swift) ---------------------

pub trait SSHOutputDelegate: Send + Sync {
    fn on_data(&self, data: Vec<u8>);
    fn on_eof(&self);
    fn on_error(&self, message: String);
}

// -- Public API -------------------------------------------------------

pub struct SSHClient {
    username: String,
    conn: Mutex<Option<connection::Connection>>,
    cmd_tx: Mutex<Option<mpsc::Sender<channel::ChannelCmd>>>,
}

impl SSHClient {
    pub fn new(host: String, port: u16, username: String) -> Result<Arc<Self>, SSHError> {
        let conn = RT
            .block_on(connection::Connection::connect(&host, port))
            .map_err(|e| SSHError::ConnectionFailed(e.to_string()))?;
        Ok(Arc::new(Self {
            username,
            conn: Mutex::new(Some(conn)),
            cmd_tx: Mutex::new(None),
        }))
    }

    pub fn authenticate_password(&self, password: String) -> Result<(), SSHError> {
        let mut guard = self.conn.lock().unwrap();
        let conn = guard.as_mut().ok_or_else(|| SSHError::Disconnected("no connection".into()))?;
        let username = self.username.clone();
        RT.block_on(conn.auth_password(&username, &password))
    }

    pub fn authenticate_key(
        &self,
        pem: String,
        passphrase: Option<String>,
    ) -> Result<(), SSHError> {
        let mut guard = self.conn.lock().unwrap();
        let conn = guard.as_mut().ok_or_else(|| SSHError::Disconnected("no connection".into()))?;
        let username = self.username.clone();
        RT.block_on(conn.auth_key(&username, &pem, passphrase.as_deref()))
    }

    pub fn open_shell(
        &self,
        cols: u16,
        rows: u16,
        delegate: Arc<dyn SSHOutputDelegate>,
    ) -> Result<(), SSHError> {
        let mut guard = self.conn.lock().unwrap();
        let conn = guard.as_mut().ok_or_else(|| SSHError::Disconnected("no connection".into()))?;
        let channel = RT.block_on(conn.open_pty_shell(cols, rows))?;
        let tx = channel::spawn_io_loop(channel, delegate);
        *self.cmd_tx.lock().unwrap() = Some(tx);
        Ok(())
    }

    pub fn write_stdin(&self, data: Vec<u8>) -> Result<(), SSHError> {
        let guard = self.cmd_tx.lock().unwrap();
        if let Some(tx) = guard.as_ref() {
            // Non-blocking send; if the channel is full the caller retries via JS backpressure.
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
    }

    pub fn server_fingerprint(&self) -> String {
        self.conn
            .lock()
            .unwrap()
            .as_ref()
            .map(|c| c.server_fingerprint())
            .unwrap_or_default()
    }
}
