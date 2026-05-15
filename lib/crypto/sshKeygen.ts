import nacl from 'tweetnacl';

// Produce a minimal OpenSSH Ed25519 key pair.
// Private key is stored in the iOS Keychain (via keychain.ts); never logged.

export interface Ed25519KeyPair {
  /** "-----BEGIN OPENSSH PRIVATE KEY-----\n...\n-----END OPENSSH PRIVATE KEY-----" */
  privatePem: string;
  /** "ssh-ed25519 AAAA... <comment>" — safe to copy to authorized_keys */
  authorizedKey: string;
}

// ── Binary helpers ────────────────────────────────────────────────────────

function uint32BE(n: number): Uint8Array {
  const b = new Uint8Array(4);
  new DataView(b.buffer).setUint32(0, n, false);
  return b;
}

function sshString(s: Uint8Array | string): Uint8Array {
  const data = typeof s === 'string' ? new TextEncoder().encode(s) : s;
  return concat([uint32BE(data.length), data]);
}

function concat(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

function toBase64(data: Uint8Array): string {
  let str = '';
  data.forEach((b) => (str += String.fromCharCode(b)));
  return btoa(str);
}

function wrapBase64(data: Uint8Array, lineLen = 70): string {
  const b64 = toBase64(data);
  return b64.match(new RegExp(`.{1,${lineLen}}`, 'g'))!.join('\n');
}

// ── OpenSSH Ed25519 private key format ───────────────────────────────────
// Spec: https://github.com/openssh/openssh-portable/blob/master/PROTOCOL.key

function buildOpenSSHPrivateKey(
  publicKey: Uint8Array,   // 32 bytes
  secretKey: Uint8Array,   // 64 bytes (nacl: seed + pubkey)
  comment: string,
): Uint8Array {
  const AUTH_MAGIC = new TextEncoder().encode('openssh-key-v1\0');
  const NONE = sshString('none');
  const EMPTY = uint32BE(0); // kdf options = empty string

  // Public key blob: type + raw pub key
  const pubBlob = concat([sshString('ssh-ed25519'), sshString(publicKey)]);

  // Private key block (padded to 8-byte boundary)
  const checkInt = new Uint8Array(4);
  crypto.getRandomValues(checkInt);

  const privateBlock = concat([
    checkInt,
    checkInt,
    sshString('ssh-ed25519'),
    sshString(publicKey),
    sshString(secretKey),
    sshString(comment),
  ]);

  // Pad privateBlock to next multiple of 8
  const padLen = (8 - (privateBlock.length % 8)) % 8;
  const padding = new Uint8Array(padLen).map((_, i) => i + 1);
  const paddedPrivate = concat([privateBlock, padding]);

  return concat([
    AUTH_MAGIC,
    NONE,       // cipher name
    NONE,       // kdf name
    EMPTY,      // kdf options
    uint32BE(1), // num keys
    sshString(pubBlob),
    sshString(paddedPrivate),
  ]);
}

// ── SSH authorized_keys public key ───────────────────────────────────────

function buildAuthorizedKey(publicKey: Uint8Array, comment: string): string {
  const blob = concat([sshString('ssh-ed25519'), sshString(publicKey)]);
  return `ssh-ed25519 ${toBase64(blob)}${comment ? ` ${comment}` : ''}`;
}

// ── Public API ────────────────────────────────────────────────────────────

export function generateEd25519KeyPair(comment = 'bassh'): Ed25519KeyPair {
  const keyPair = nacl.sign.keyPair();

  const raw = buildOpenSSHPrivateKey(keyPair.publicKey, keyPair.secretKey, comment);
  const privatePem = [
    '-----BEGIN OPENSSH PRIVATE KEY-----',
    wrapBase64(raw),
    '-----END OPENSSH PRIVATE KEY-----',
  ].join('\n');

  const authorizedKey = buildAuthorizedKey(keyPair.publicKey, comment);

  return { privatePem, authorizedKey };
}

/** Returns a short SHA-256-like fingerprint for display purposes only.
 *  The real fingerprint comes from the Rust layer after connect. */
export function publicKeyFingerprint(authorizedKey: string): string {
  const b64 = authorizedKey.split(' ')[1] ?? '';
  // Use the last 8 chars of the base64 as a display "short ID"
  return b64.slice(-8);
}
