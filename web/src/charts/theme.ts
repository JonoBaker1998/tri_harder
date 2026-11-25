import { useEffect, useState } from 'react'

const NAMES = ['--swim', '--bike', '--run', '--strength', '--other', '--accent', '--muted', '--line', '--surface', '--text', '--amber', '--red', '--green'] as const
type Theme = Record<(typeof NAMES)[number], string>

function read(): Theme {
  const cs = getComputedStyle(document.documentElement)
  return Object.fromEntries(NAMES.map((n) => [n, cs.getPropertyValue(n).trim()])) as Theme
}

/** CSS custom properties as concrete colours for SVG charts; follows light/dark changes. */
export function useTheme(): Theme {
  const [t, setT] = useState<Theme>(read)
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const on = () => setT(read())
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return t
}

export const axis = (t: Theme) => ({ stroke: t['--line'], tick: { fill: t['--muted'], fontSize: 12 }, tickLine: false })
