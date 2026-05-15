use thiserror::Error;

#[derive(Debug, Error, uniffi::Error)]
pub enum SSHError {
    #[error("Connection failed: {0}")]
    ConnectionFailed(String),
    #[error("Authentication failed: {0}")]
    AuthFailed(String),
    #[error("Channel error: {0}")]
    ChannelError(String),
    #[error("Invalid key: {0}")]
    InvalidKey(String),
    #[error("I/O error: {0}")]
    IOError(String),
    #[error("Disconnected")]
    Disconnected(String),
}

impl From<russh::Error> for SSHError {
    fn from(e: russh::Error) -> Self {
        SSHError::ConnectionFailed(e.to_string())
    }
}

impl From<russh_keys::Error> for SSHError {
    fn from(e: russh_keys::Error) -> Self {
        SSHError::InvalidKey(e.to_string())
    }
}

impl From<std::io::Error> for SSHError {
    fn from(e: std::io::Error) -> Self {
        SSHError::IOError(e.to_string())
    }
}
