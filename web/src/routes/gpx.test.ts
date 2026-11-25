import { describe, expect, it } from 'vitest'
import { toGpx } from './gpx'

describe('toGpx', () => {
  it('contains trkpt count == coords length and escapes "&" in name', () => {
    const xml = toGpx('Parks & canals', [[52.1, 4.1, 3], [52.2, 4.2], [52.3, 4.3, 5]])
    expect(xml.match(/<trkpt /g)!.length).toBe(3)
    expect(xml).toContain('<name>Parks &amp; canals</name>')
    expect(xml).toContain('<trkpt lat="52.1" lon="4.1"><ele>3</ele></trkpt>')
    expect(xml.startsWith('<?xml')).toBe(true)
  })
})
