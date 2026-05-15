import AsyncStorage from '@react-native-async-storage/async-storage';
import type { SSHKeyMetadata } from '@/types/SSHKey';
import { deletePrivateKey, deletePassphrase } from './keychain';

const KEYS_KEY = '@bassh/sshkeys';

async function readAll(): Promise<SSHKeyMetadata[]> {
  const raw = await AsyncStorage.getItem(KEYS_KEY);
  return raw ? (JSON.parse(raw) as SSHKeyMetadata[]) : [];
}

export async function getAllKeys(): Promise<SSHKeyMetadata[]> {
  return readAll();
}

export async function getKeyMetadata(id: string): Promise<SSHKeyMetadata | null> {
  const keys = await readAll();
  return keys.find((k) => k.id === id) ?? null;
}

export async function saveKeyMetadata(meta: SSHKeyMetadata): Promise<void> {
  const keys = await readAll();
  const idx = keys.findIndex((k) => k.id === meta.id);
  if (idx >= 0) {
    keys[idx] = meta;
  } else {
    keys.push(meta);
  }
  await AsyncStorage.setItem(KEYS_KEY, JSON.stringify(keys));
}

export async function deleteKey(id: string): Promise<void> {
  const keys = await readAll();
  await AsyncStorage.setItem(KEYS_KEY, JSON.stringify(keys.filter((k) => k.id !== id)));
  // Also remove the private key and passphrase from the Keychain.
  await deletePrivateKey(id);
  await deletePassphrase(id);
}
