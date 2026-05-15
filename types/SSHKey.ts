export type KeyType = 'ed25519';

export interface SSHKeyMetadata {
  id: string;
  name: string;
  type: KeyType;
  /** SSH authorized_keys line — not sensitive, stored in AsyncStorage. */
  publicKey: string;
  createdAt: number;
  hasPassphrase: boolean;
}
