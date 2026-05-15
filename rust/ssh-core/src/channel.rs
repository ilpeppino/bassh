use russh::{client, ChannelMsg};
use tokio::sync::mpsc;

pub enum ChannelCmd {
    Write(Vec<u8>),
    Resize { cols: u32, rows: u32 },
    Disconnect,
}

/// Spawns a tokio task that owns the SSH channel and drives full-duplex I/O.
///
/// * `out_tx` — output data (stdout + stderr) from the remote shell flows here.
/// * Returns a sender for stdin data, resize signals, and disconnect.
pub fn spawn_io_loop(
    mut channel: russh::Channel<client::Msg>,
    out_tx: mpsc::Sender<Vec<u8>>,
) -> mpsc::Sender<ChannelCmd> {
    let (cmd_tx, mut cmd_rx) = mpsc::channel::<ChannelCmd>(64);

    tokio::spawn(async move {
        loop {
            tokio::select! {
                biased;
                cmd = cmd_rx.recv() => {
                    match cmd {
                        Some(ChannelCmd::Write(data)) => {
                            if channel.data(data.as_slice()).await.is_err() {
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
                msg = channel.wait() => {
                    match msg {
                        Some(ChannelMsg::Data { data }) => {
                            // Best-effort: if the receiver dropped, stop the loop.
                            if out_tx.send(data.to_vec()).await.is_err() {
                                break;
                            }
                        }
                        Some(ChannelMsg::ExtendedData { data, .. }) => {
                            let _ = out_tx.send(data.to_vec()).await;
                        }
                        Some(ChannelMsg::Eof) | None => break,
                        Some(ChannelMsg::ExitStatus { .. }) => {}
                        _ => {}
                    }
                }
            }
        }
    });

    cmd_tx
}
