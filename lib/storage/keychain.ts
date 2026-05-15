import * as SecureStore from 'expo-secure-store';

// Keys stored in iOS Keychain via expo-secure-store.
// Values are size-limited to ~2 KB — sufficient for passwords and Ed25519 PEMs.

function passwordKey(hostId: string) {
  return `bassh.pwd.${hostId}`;
}

function privateKeyPemKey(keyId: string) {
  return `bassh.pem.${keyId}`;
}

function passphraseKey(keyId: string) {
  return `bassh.pp.${keyId}`;
}

// ── Passwords ──────────────────────────────────────────────────────────────

export async function savePassword(hostId: string, password: string): Promise<void> {
  await SecureStore.setItemAsync(passwordKey(hostId), password);
}

export async function getPassword(hostId: string): Promise<string | null> {
  return SecureStore.getItemAsync(passwordKey(hostId));
}

export async function deletePassword(hostId: string): Promise<void> {
  await SecureStore.deleteItemAsync(passwordKey(hostId));
}

// ── Private keys ───────────────────────────────────────────────────────────

export async function savePrivateKey(keyId: string, pem: string): Promise<void> {
  await SecureStore.setItemAsync(privateKeyPemKey(keyId), pem);
}

export async function getPrivateKey(keyId: string): Promise<string | null> {
  return SecureStore.getItemAsync(privateKeyPemKey(keyId));
}

export async function deletePrivateKey(keyId: string): Promise<void> {
  await SecureStore.deleteItemAsync(privateKeyPemKey(keyId));
}

// ── Passphrases ────────────────────────────────────────────────────────────

export async function savePassphrase(keyId: string, passphrase: string): Promise<void> {
  await SecureStore.setItemAsync(passphraseKey(keyId), passphrase);
}

export async function getPassphrase(keyId: string): Promise<string | null> {
  return SecureStore.getItemAsync(passphraseKey(keyId));
}

export async function deletePassphrase(keyId: string): Promise<void> {
  await SecureStore.deleteItemAsync(passphraseKey(keyId));
}
