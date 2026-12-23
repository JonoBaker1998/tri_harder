import { afterEach, describe, expect, it, vi } from 'vitest'
import { locate, locationError } from './locate'

afterEach(() => vi.unstubAllGlobals())

describe('locationError', () => {
  it('explains a blocked permission, including the macOS setting', () => {
    expect(locationError(1)).toMatch(/blocked/i)
    expect(locationError(1)).toMatch(/Location Services/)
  })
  it('explains unavailable and timeout', () => {
    expect(locationError(2)).toMatch(/Wi-Fi/)
    expect(locationError(3)).toMatch(/took too long/i)
  })
})

describe('locate', () => {
  it('resolves rounded coordinates', async () => {
    vi.stubGlobal('navigator', { geolocation: { getCurrentPosition: (ok: PositionCallback) => ok({ coords: { latitude: -33.123456, longitude: 18.987654 } } as GeolocationPosition) } })
    await expect(locate()).resolves.toEqual({ lat: -33.12346, lon: 18.98765 })
  })
  it('rejects with the friendly message', async () => {
    vi.stubGlobal('navigator', { geolocation: { getCurrentPosition: (_: PositionCallback, err: PositionErrorCallback) => err({ code: 1 } as GeolocationPositionError) } })
    await expect(locate()).rejects.toThrow(/blocked/i)
  })
})
