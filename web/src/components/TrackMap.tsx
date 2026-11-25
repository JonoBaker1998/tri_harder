import { useEffect } from 'react'
import { MapContainer, Polyline, TileLayer, useMap } from 'react-leaflet'
import type { LatLngTuple } from 'leaflet'

function Fit({ lines }: { lines: LatLngTuple[][] }) {
  const map = useMap()
  useEffect(() => {
    const pts = lines.flat()
    if (pts.length > 1) map.fitBounds(pts, { padding: [20, 20] })
  }, [map, lines])
  return null
}

export const OSM_TILES = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png'
export const OSM_ATTR = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'

export default function TrackMap({ lines, colors }: { lines: LatLngTuple[][]; colors?: string[] }) {
  if (!lines.some((l) => l.length > 1)) return null
  return (
    <MapContainer className="map" center={lines[0][0]} zoom={13} scrollWheelZoom={false}>
      <TileLayer url={OSM_TILES} attribution={OSM_ATTR} />
      {lines.map((l, i) => <Polyline key={i} positions={l} pathOptions={{ color: colors?.[i] ?? '#0f6e78', weight: 4 }} />)}
      <Fit lines={lines} />
    </MapContainer>
  )
}
