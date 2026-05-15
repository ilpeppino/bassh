use russh::{
    client::{self, Config, Handle, AuthResult},
    keys::{decode_secret_key, key::PrivateKeyWithHashAlg, HashAlg, PrivateKey, PublicKey},
};
use std::sync::{Arc, Mutex};

use crate::error::SSHError;

pub struct ClientHandler {
    pub fingerprint: Arc<Mutex<String>>,
}

impl client::Handler for ClientHandler {
    type Error = russh::Error;

    fn check_server_key(
        &mut self,
        server_public_key: &PublicKey,
    ) -> impl std::future::Future<Output = Result<bool, Self::Error>> + Send {
        let fp = format!("{}", server_public_key.fingerprint(HashAlg::Sha256));
        if let Ok(mut guard) = self.fingerprint.lock() {
            *guard = fp;
        }
        async { Ok(true) }
    }
}

pub struct Connection {
    pub handle: Handle<ClientHandler>,
    pub fingerprint: Arc<Mutex<String>>,
    username: String,
}

impl Connection {
    pub async fn connect(host: &str, port: u16, username: String) -> Result<Self, SSHError> {
        let fingerprint = Arc::new(Mutex::new(String::new()));
        let config = Arc::new(Config {
            keepalive_interval: Some(std::time::Duration::from_secs(30)),
            ..Default::default()
        });
        let handler = ClientHandler { fingerprint: Arc::clone(&fingerprint) };
        let handle = client::connect(config, (host, port), handler)
            .await
            .map_err(|e| SSHError::ConnectionFailed(e.to_string()))?;
        Ok(Self { handle, fingerprint, username })
    }

    pub async fn auth_password(&mut self, password: &str) -> Result<(), SSHError> {
        let result = self.handle
            .authenticate_password(&self.username, password)
            .await
            .map_err(|e| SSHError::AuthFailed(e.to_string()))?;
        require_success(result, "password")
    }

    pub async fn auth_key(&mut self, pem: &str, passphrase: Option<&str>) -> Result<(), SSHError> {
        let key: PrivateKey = decode_secret_key(pem, passphrase)
            .map_err(|e| SSHError::InvalidKey(e.to_string()))?;
        let key_with_hash = PrivateKeyWithHashAlg::new(Arc::new(key), None);
        let result = self.handle
            .authenticate_publickey(&self.username, key_with_hash)
            .await
            .map_err(|e| SSHError::AuthFailed(e.to_string()))?;
        require_success(result, "publickey")
    }

    pub async fn open_pty_shell(
        &mut self,
        cols: u16,
        rows: u16,
    ) -> Result<russh::Channel<client::Msg>, SSHError> {
        let channel = self.handle
            .channel_open_session()
            .await
            .map_err(|e| SSHError::ChannelError(e.to_string()))?;
        channel
            .request_pty(false, "xterm-256color", cols as u32, rows as u32, 0, 0, &[])
            .await
            .map_err(|e| SSHError::ChannelError(e.to_string()))?;
        channel
            .request_shell(false)
            .await
            .map_err(|e| SSHError::ChannelError(e.to_string()))?;
        Ok(channel)
    }

    pub fn server_fingerprint(&self) -> String {
        self.fingerprint.lock().map(|g| g.clone()).unwrap_or_default()
    }
}

fn require_success(result: AuthResult, method: &str) -> Result<(), SSHError> {
    if result.success() {
        Ok(())
    } else {
        Err(SSHError::AuthFailed(format!("{method} authentication rejected")))
    }
}
