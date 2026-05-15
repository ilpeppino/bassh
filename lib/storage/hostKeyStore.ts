import AsyncStorage from '@react-native-async-storage/async-storage';

// TOFU (Trust On First Use) host-key registry.
// Maps "hostname:port" → last-seen SHA-256 fingerprint.
// Fingerprints are not sensitive — they're equivalent to public key metadata.

const KEY = '@bassh/hostkeys';

type FingerprintMap = Record<string, string>;

async function readMap(): Promise<FingerprintMap> {
  const raw = await AsyncStorage.getItem(KEY);
  return raw ? (JSON.parse(raw) as FingerprintMap) : {};
}

function hostKey(hostname: string, port: number) {
  return `${hostname}:${port}`;
}

export async function getKnownFingerprint(
  hostname: string,
  port: number,
): Promise<string | null> {
  const map = await readMap();
  return map[hostKey(hostname, port)] ?? null;
}

export async function trustFingerprint(
  hostname: string,
  port: number,
  fingerprint: string,
): Promise<void> {
  const map = await readMap();
  map[hostKey(hostname, port)] = fingerprint;
  await AsyncStorage.setItem(KEY, JSON.stringify(map));
}

export async function removeKnownHost(hostname: string, port: number): Promise<void> {
  const map = await readMap();
  delete map[hostKey(hostname, port)];
  await AsyncStorage.setItem(KEY, JSON.stringify(map));
}

/**
 * Returns 'trusted' | 'first-use' | 'mismatch'.
 * Caller should abort and warn the user on 'mismatch'.
 */
export async function verifyFingerprint(
  hostname: string,
  port: number,
  fingerprint: string,
): Promise<'trusted' | 'first-use' | 'mismatch'> {
  const known = await getKnownFingerprint(hostname, port);
  if (!known) return 'first-use';
  return known === fingerprint ? 'trusted' : 'mismatch';
}
