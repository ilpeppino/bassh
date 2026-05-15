use async_trait::async_trait;
use russh::{client, keys::key::PublicKey};
use sha2::{Digest, Sha256};
use std::sync::{Arc, Mutex};

use crate::error::SSHError;

/// russh client handler — records the server's host-key fingerprint on first connect.
pub struct ClientHandler {
    pub fingerprint: Arc<Mutex<String>>,
}

#[async_trait]
impl client::Handler for ClientHandler {
    type Error = russh::Error;

    async fn check_server_key(
        &mut self,
        server_public_key: &PublicKey,
    ) -> Result<bool, Self::Error> {
        // Compute SHA-256 fingerprint of the wire-format public key blob.
        let blob = server_public_key.public_key_bytes();
        let hash = Sha256::digest(&blob);
        let fp = format!("SHA256:{}", base64::engine::general_purpose::STANDARD_NO_PAD.encode(hash));
        if let Ok(mut guard) = self.fingerprint.lock() {
            *guard = fp;
        }
        // Accept all keys now; Milestone 3 adds TOFU verification against stored fingerprints.
        Ok(true)
    }
}

/// Thin wrapper around the russh `Handle` that we can hold behind a Mutex.
pub struct Connection {
    pub handle: client::Handle<ClientHandler>,
    pub fingerprint: Arc<Mutex<String>>,
}

impl Connection {
    pub async fn connect(host: &str, port: u16) -> Result<Self, SSHError> {
        let fingerprint = Arc::new(Mutex::new(String::new()));
        let config = Arc::new(client::Config {
            keepalive_interval: Some(std::time::Duration::from_secs(30)),
            ..Default::default()
        });
        let handler = ClientHandler {
            fingerprint: Arc::clone(&fingerprint),
        };
        let handle = client::connect(config, (host, port), handler)
            .await
            .map_err(|e| SSHError::ConnectionFailed(e.to_string()))?;
        Ok(Self { handle, fingerprint })
    }

    pub async fn auth_password(&mut self, username: &str, password: &str) -> Result<(), SSHError> {
        let ok = self
            .handle
            .authenticate_password(username, password)
            .await
            .map_err(|e| SSHError::AuthFailed(e.to_string()))?;
        crate::channel::require_auth(ok, "password")
    }

    pub async fn auth_key(
        &mut self,
        username: &str,
        pem: &str,
        passphrase: Option<&str>,
    ) -> Result<(), SSHError> {
        let keypair = russh_keys::decode_secret_key(pem, passphrase)
            .map_err(|e| SSHError::InvalidKey(e.to_string()))?;
        let ok = self
            .handle
            .authenticate_publickey(username, Arc::new(keypair))
            .await
            .map_err(|e| SSHError::AuthFailed(e.to_string()))?;
        crate::channel::require_auth(ok, "publickey")
    }

    pub async fn open_pty_shell(
        &mut self,
        cols: u16,
        rows: u16,
    ) -> Result<russh::Channel<client::Msg>, SSHError> {
        let mut channel = self
            .handle
            .channel_open_session()
            .await
            .map_err(|e| SSHError::ChannelError(e.to_string()))?;

        channel
            .request_pty(
                false,
                "xterm-256color",
                cols as u32,
                rows as u32,
                0,
                0,
                &[],
            )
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
