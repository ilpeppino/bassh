export interface SSHAuthPassword {
  type: 'password';
  password: string;
}

export interface SSHAuthKey {
  type: 'key';
  pem: string;
  passphrase?: string;
}

export type SSHAuth = SSHAuthPassword | SSHAuthKey;

export interface SSHConfig {
  host: string;
  port: number;
  username: string;
  auth: SSHAuth;
}
