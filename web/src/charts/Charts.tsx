import { Area, AreaChart, Bar, BarChart, CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { FitnessPoint, WeekCompliance } from '../types'
import { SPORT_LABEL } from '../format'
import { axis, useTheme } from './theme'

const SPORTS = ['swim', 'bike', 'run', 'strength', 'other'] as const
const shortWeek = (w: string) => w.slice(5)
const shortDate = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short' })

function Legend({ items }: { items: { label: string; color: string; line?: boolean }[] }) {
  return <div className="legend">{items.map((i) => <span key={i.label}><i className={i.line ? 'line' : ''} style={{ background: i.color }} />{i.label}</span>)}</div>
}

export function WeeklyVolume({ weeks }: { weeks: WeekCompliance[] }) {
  const t = useTheme()
  const present = SPORTS.filter((s) => weeks.some((w) => w.by_sport[s]?.actual_min))
  const data = weeks.map((w) => ({
    week: w.week,
    ...Object.fromEntries(present.map((s) => [s, +((w.by_sport[s]?.actual_min ?? 0) / 60).toFixed(2)])),
  }))
  return (
    <>
      {present.length > 1 && <Legend items={present.map((s) => ({ label: SPORT_LABEL[s], color: t[`--${s}`] }))} />}
      <div className="chart">
        <ResponsiveContainer>
          <BarChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke={t['--line']} strokeDasharray="0" />
            <XAxis dataKey="week" tickFormatter={shortWeek} {...axis(t)} />
            <YAxis unit="h" {...axis(t)} axisLine={false} />
            <Tooltip cursor={{ fill: t['--line'], opacity: 0.4 }} content={({ active, payload, label }) => active && payload?.length ? (
              <div className="tip"><strong>{label}</strong>
                {payload.filter((p) => Number(p.value) > 0).map((p) => <div key={String(p.dataKey)}><span className="k">{SPORT_LABEL[String(p.dataKey)]}</span> {Number(p.value).toFixed(1)} h</div>)}
                <div><span className="k">Total</span> {payload.reduce((a, p) => a + Number(p.value), 0).toFixed(1)} h</div>
              </div>) : null} />
            {present.map((s, i) => (
              <Bar isAnimationActive={false} key={s} dataKey={s} stackId="v" fill={t[`--${s}`]} stroke={t['--surface']} strokeWidth={2}
                radius={i === present.length - 1 ? [4, 4, 0, 0] : 0} maxBarSize={28} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </>
  )
}

export function FitnessChart({ points }: { points: FitnessPoint[] }) {
  const t = useTheme()
  return (
    <>
      <Legend items={[{ label: 'Fitness (CTL, 42-day)', color: t['--accent'], line: true }, { label: 'Fatigue (ATL, 7-day)', color: t['--bike'], line: true }]} />
      <div className="chart">
        <ResponsiveContainer>
          <LineChart data={points} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke={t['--line']} />
            <XAxis dataKey="date" tickFormatter={shortDate} minTickGap={40} {...axis(t)} />
            <YAxis {...axis(t)} axisLine={false} />
            <Tooltip content={({ active, payload, label }) => active && payload?.length ? (
              <div className="tip"><strong>{shortDate(String(label))}</strong>
                <div><span className="k">Fitness</span> {payload[0].payload.ctl}</div>
                <div><span className="k">Fatigue</span> {payload[0].payload.atl}</div>
                <div><span className="k">Form</span> {payload[0].payload.tsb}</div>
                <div><span className="k">Load that day</span> {payload[0].payload.load}</div>
              </div>) : null} />
            <Line isAnimationActive={false} type="monotone" dataKey="ctl" stroke={t['--accent']} strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
            <Line isAnimationActive={false} type="monotone" dataKey="atl" stroke={t['--bike']} strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </>
  )
}

export function FormChart({ points }: { points: FitnessPoint[] }) {
  const t = useTheme()
  return (
    <div className="chart-sm">
      <ResponsiveContainer>
        <LineChart data={points} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke={t['--line']} />
          <XAxis dataKey="date" tickFormatter={shortDate} minTickGap={40} {...axis(t)} />
          <YAxis {...axis(t)} axisLine={false} />
          <ReferenceLine y={0} stroke={t['--muted']} />
          <ReferenceLine y={-30} stroke={t['--red']} strokeDasharray="4 4" label={{ value: 'overreaching', fill: t['--muted'], fontSize: 11, position: 'insideBottomLeft' }} />
          <Tooltip content={({ active, payload, label }) => active && payload?.length ? (
            <div className="tip"><strong>{shortDate(String(label))}</strong><div><span className="k">Form (TSB)</span> {payload[0].payload.tsb}</div></div>) : null} />
          <Line isAnimationActive={false} type="monotone" dataKey="tsb" stroke={t['--text']} strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

export function ComplianceChart({ weeks }: { weeks: WeekCompliance[] }) {
  const t = useTheme()
  const data = weeks.filter((w) => w.compliance != null).map((w) => ({ week: w.week, pct: Math.round((w.compliance ?? 0) * 100) }))
  if (!data.length) return null
  return (
    <>
    <div className="small muted">Dashed line: 85% (on track). Dotted line: 65% (slightly off). Finished weeks only.</div>
    <div className="chart-sm">
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke={t['--line']} />
          <XAxis dataKey="week" tickFormatter={shortWeek} {...axis(t)} />
          <YAxis unit="%" domain={[0, 100]} {...axis(t)} axisLine={false} />
          <ReferenceLine y={85} stroke={t['--muted']} strokeDasharray="4 4" />
          <ReferenceLine y={65} stroke={t['--muted']} strokeDasharray="2 4" />
          <Tooltip cursor={{ fill: t['--line'], opacity: 0.4 }} content={({ active, payload, label }) => active && payload?.length ? (
            <div className="tip"><strong>{label}</strong><div><span className="k">Plan done</span> {payload[0].value}%</div></div>) : null} />
          <Bar isAnimationActive={false} dataKey="pct" fill={t['--accent']} radius={[4, 4, 0, 0]} maxBarSize={28} />
        </BarChart>
      </ResponsiveContainer>
    </div>
    </>
  )
}

export function ElevationChart({ points, color, onHover }: {
  points: { km: number; ele: number }[]; color: string; onHover?: (i: number | null) => void
}) {
  const t = useTheme()
  if (points.length < 2) return <div className="small muted">No elevation data for this route.</div>
  const eles = points.map((p) => p.ele)
  const lo = Math.min(...eles), hi = Math.max(...eles)
  const pad = Math.max(10, (hi - lo) * 0.15)
  return (
    <div className="chart-sm">
      <ResponsiveContainer>
        <AreaChart data={points} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}
          onMouseMove={(s) => onHover?.(s?.activeTooltipIndex != null ? Number(s.activeTooltipIndex) : null)}
          onMouseLeave={() => onHover?.(null)}>
          <CartesianGrid vertical={false} stroke={t['--line']} />
          <XAxis dataKey="km" type="number" domain={[0, 'dataMax']} tickFormatter={(v) => `${Math.round(v)} km`} {...axis(t)} />
          <YAxis dataKey="ele" domain={[Math.floor(lo - pad), Math.ceil(hi + pad)]} unit=" m" width={64} {...axis(t)} axisLine={false} />
          <Tooltip cursor={{ stroke: t['--muted'] }} content={({ active, payload }) => active && payload?.length ? (
            <div className="tip"><div><span className="k">Distance</span> {Number(payload[0].payload.km).toFixed(1)} km</div>
              <div><span className="k">Elevation</span> {Math.round(Number(payload[0].payload.ele))} m</div></div>) : null} />
          <Area isAnimationActive={false} type="monotone" dataKey="ele" stroke={color} strokeWidth={2} fill={color} fillOpacity={0.18} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}
