// Browser geolocation with errors a person can act on.
import type { LatLon } from './routes/geo'

export function locationError(code: number): string {
  switch (code) {
    case 1:
      return 'Location is blocked. Allow it for this site (click the icon left of the address bar), and on a Mac also turn on ' +
        'System Settings → Privacy & Security → Location Services for your browser. Or search for the place instead.'
    case 2:
      return "Your device couldn't work out where you are. On a Mac this needs Wi-Fi switched on. Or search for the place instead."
    case 3:
      return 'Finding your location took too long. Try again, or search for the place instead.'
    default:
      return 'Could not get your location. Search for the place instead.'
  }
}

export function locate(): Promise<LatLon> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('This browser has no location support. Search for the place instead.'))
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: +p.coords.latitude.toFixed(5), lon: +p.coords.longitude.toFixed(5) }),
      (e) => reject(new Error(locationError(e.code))),
      { timeout: 15000, maximumAge: 600000 },
    )
  })
}
