const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export function toGpx(name: string, coords: number[][]): string {
  const pts = coords
    .map(([lat, lon, ele]) => `<trkpt lat="${lat}" lon="${lon}">${ele != null ? `<ele>${ele}</ele>` : ''}</trkpt>`)
    .join('\n      ')
  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="tri_harder" xmlns="http://www.topografix.com/GPX/1/1">
  <metadata><name>${esc(name)}</name></metadata>
  <trk>
    <name>${esc(name)}</name>
    <trkseg>
      ${pts}
    </trkseg>
  </trk>
</gpx>
`
}

export function downloadGpx(name: string, coords: number[][]) {
  const blob = new Blob([toGpx(name, coords)], { type: 'application/gpx+xml' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `${name.replace(/[^\w-]+/g, '_').slice(0, 60)}.gpx`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
