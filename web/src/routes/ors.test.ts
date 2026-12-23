import { afterEach, describe, expect, it, vi } from 'vitest'
import { roundTrip } from './ors'

afterEach(() => vi.unstubAllGlobals())

describe('openrouteservice client', () => {
  it('calls the HeiGIT endpoint (api.openrouteservice.org is shut down)', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ features: [{ geometry: { coordinates: [[18.4, -33.9, 10]] }, properties: { summary: { distance: 5000 }, ascent: 20 } }] }),
    })
    vi.stubGlobal('fetch', fetchMock)
    const r = await roundTrip({ lat: -33.9, lon: 18.4 }, 'run', 5000, 1, 'KEY')
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.heigit.org/openrouteservice/v2/directions/foot-walking/geojson')
    expect(r.distanceM).toBe(5000)
  })
})
