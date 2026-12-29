/* Backup encryption, done here in the browser. The passphrase never leaves this page.
 *
 * File: "ECHOENC1" | iterations (4 bytes) | salt (16) | iv (12) | AES-256-GCM ciphertext
 * Everything before the ciphertext is authenticated too, so no byte can change unnoticed.
 * The key comes from the passphrase by PBKDF2-SHA256, slow on purpose against guessing. */
const MAGIC = new TextEncoder().encode('ECHOENC1');
const ITERATIONS = 600000;
const HEADER = 8 + 4 + 16 + 12;

export const MIN_PASSPHRASE = 12;
export const cleanPassphrase = (p) => p.normalize('NFKC').trim().replace(/\s+/g, ' ');

const deriveKey = async (passphrase, salt, iterations, use) => {
  const raw = await crypto.subtle.importKey('raw', new TextEncoder().encode(cleanPassphrase(passphrase)), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, raw, { name: 'AES-GCM', length: 256 }, false, [use]);
};

export const encrypt = async (data, passphrase) => {
  const header = new Uint8Array(HEADER);
  header.set(MAGIC);
  new DataView(header.buffer).setUint32(8, ITERATIONS);
  crypto.getRandomValues(header.subarray(12));
  const salt = header.slice(12, 28);
  const iv = header.slice(28);
  const key = await deriveKey(passphrase, salt, ITERATIONS, 'encrypt');
  const sealed = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: header }, key, data);
  const out = new Uint8Array(HEADER + sealed.byteLength);
  out.set(header);
  out.set(new Uint8Array(sealed), HEADER);
  return out;
};

/* null when the passphrase is wrong; the two cases cannot be told apart. */
export const decrypt = async (bytes, passphrase) => {
  const header = bytes.slice(0, HEADER);
  const iterations = bytes.length > HEADER + 16 ? new DataView(header.buffer).getUint32(8) : 0;
  if (!MAGIC.every((b, i) => header[i] === b) || iterations < 100000 || iterations > 10000000) {
    throw new Error('هذا الملف ليس نسخة احتياطية من صدى، أو أنه تالف.');
  }
  const key = await deriveKey(passphrase, header.slice(12, 28), iterations, 'decrypt');
  try {
    return await crypto.subtle.decrypt({ name: 'AES-GCM', iv: header.slice(28), additionalData: header }, key, bytes.slice(HEADER));
  } catch {
    return null;
  }
};

export const sha256 = async (bytes) =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(b => b.toString(16).padStart(2, '0')).join('');
