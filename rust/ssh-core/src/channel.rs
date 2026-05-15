use russh::client;
use russh::ChannelMsg;
use std::sync::Arc;
use tokio::sync::mpsc;

use crate::SSHOutputDelegate;
use crate::error::SSHError;

pub enum ChannelCmd {
    Write(Vec<u8>),
    Resize { cols: u32, rows: u32 },
    Disconnect,
}

/// Spawns a tokio task that owns the channel and drives the read/write loop.
/// Returns a sender for sending stdin data and resize events.
pub fn spawn_io_loop(
    mut channel: russh::Channel<client::Msg>,
    delegate: Arc<dyn SSHOutputDelegate>,
) -> mpsc::Sender<ChannelCmd> {
    let (tx, mut rx) = mpsc::channel::<ChannelCmd>(64);

    tokio::spawn(async move {
        loop {
            tokio::select! {
                biased;

                // Outbound commands from RN (stdin writes, resize, disconnect)
                cmd = rx.recv() => {
                    match cmd {
                        Some(ChannelCmd::Write(data)) => {
                            if let Err(e) = channel.data(data.as_slice()).await {
                                delegate.on_error(e.to_string());
                                break;
                            }
                        }
                        Some(ChannelCmd::Resize { cols, rows }) => {
                            let _ = channel.window_change(cols, rows, 0, 0).await;
                        }
                        Some(ChannelCmd::Disconnect) | None => {
                            let _ = channel.eof().await;
                            break;
                        }
                    }
                }

                // Inbound data from the remote shell
                msg = channel.wait() => {
                    match msg {
                        Some(ChannelMsg::Data { data }) => {
                            delegate.on_data(data[..].to_vec());
                        }
                        Some(ChannelMsg::ExtendedData { data, .. }) => {
                            // stderr — write as normal output so it appears in the terminal
                            delegate.on_data(data[..].to_vec());
                        }
                        Some(ChannelMsg::Eof) | None => {
                            delegate.on_eof();
                            break;
                        }
                        Some(ChannelMsg::ExitStatus { exit_status }) => {
                            if exit_status != 0 {
                                delegate.on_error(format!("Process exited with status {exit_status}"));
                            }
                        }
                        _ => {}
                    }
                }
            }
        }
    });

    tx
}

/// Validates that the authentication result was successful.
pub fn require_auth(ok: bool, method: &str) -> Result<(), SSHError> {
    if ok {
        Ok(())
    } else {
        Err(SSHError::AuthFailed(format!("{method} authentication rejected")))
    }
}
