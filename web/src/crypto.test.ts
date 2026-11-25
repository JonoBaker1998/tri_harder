import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { decryptBundle, UnlockError } from './crypto'

const fixture = readFileSync(fileURLToPath(new URL('../../tests/fixtures/sample.enc', import.meta.url)))
const buf = fixture.buffer.slice(fixture.byteOffset, fixture.byteOffset + fixture.byteLength)

describe('decryptBundle', () => {
  it('decrypts python fixture', async () => {
    expect(await decryptBundle(buf, 'test-pass')).toEqual({ hello: 'world' })
  })
  it('wrong passphrase throws UnlockError', async () => {
    await expect(decryptBundle(buf, 'nope')).rejects.toBeInstanceOf(UnlockError)
  })
  it('garbage file throws UnlockError', async () => {
    await expect(decryptBundle(new TextEncoder().encode('<html>').buffer, 'x')).rejects.toBeInstanceOf(UnlockError)
  })
})
