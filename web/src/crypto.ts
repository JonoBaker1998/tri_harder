// Decrypts public/data.enc written by `python -m tri publish`.
// Layout: "TRI1" | salt(16) | iv(12) | AES-256-GCM ciphertext+tag. PBKDF2-SHA256, 310000 iterations.
export class UnlockError extends Error {}

const ITERATIONS = 310_000

export async function decryptBundle(buf: ArrayBuffer, pass: string): Promise<unknown> {
  const bytes = new Uint8Array(buf)
  if (bytes.length < 48 || new TextDecoder().decode(bytes.slice(0, 4)) !== 'TRI1') {
    throw new UnlockError("This isn't a tri_harder data file.")
  }
  const salt = bytes.slice(4, 20)
  const iv = bytes.slice(20, 32)
  const ct = bytes.slice(32)
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey'])
  const key = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITERATIONS },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt'],
  )
  let plain: ArrayBuffer
  try {
    plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ct)
  } catch {
    throw new UnlockError("Couldn't unlock — check the passphrase.")
  }
  return JSON.parse(new TextDecoder().decode(plain))
}
