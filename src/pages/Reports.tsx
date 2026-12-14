import { useMemo, useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ArrowDownRight, ArrowUpRight, CalendarCheck2, CalendarX2, Download, Table2, UserX, UsersRound } from 'lucide-react'
import { useDb } from '../state/DataContext'
import { useToast } from '../state/Toasts'
import { useNow } from '../hooks/useNow'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { fmt, formatDateRange } from '../lib/dates'
import {
  compareTotals,
  previousPeriod,
  rangeDays,
  serviceMix,
  startsBeforeData,
  utilisation,
  utilisationByStaff,
  volumeSeries,
  type DateRange,
  type Granularity,
  type VolumePoint,
} from '../lib/reports'
import { closedRange, fromParam, isPreset, toParam, type RangePreset } from '../lib/ranges'
import { downloadCsv, toCsv } from '../lib/csv'
import { cn } from '../lib/cn'
import { PageHeader } from '../components/layout/PageHeader'
import { Panel, PanelHeader } from '../components/ui/Panel'
import { Segmented } from '../components/ui/Segmented'
import { Select } from '../components/ui/Select'
import { Button } from '../components/ui/Button'
import { Avatar } from '../components/ui/Avatar'
import { EmptyState } from '../components/ui/EmptyState'
import { DateRangeFilter, resolveRange, type RangeValue } from '../components/ui/DateRangeFilter'

const PRESETS = ['last_7', 'last_14', 'last_30', 'last_90', 'this_week', 'this_month', 'last_month'] as const
const DEFAULT_PRESET: RangePreset = 'last_14'

/** Single-series marks: one validated violet that clears 3:1 on the panel surface. */
const SERIES = '#8d64ff'
const GRID = '#2c2770'
const AXIS_TEXT = '#a39fcd'

const TONES = {
  violet: 'bg-brand/18 text-brand-soft ring-brand/30',
  green: 'bg-st-confirmed/15 text-good ring-st-confirmed/30',
  red: 'bg-st-cancelled/15 text-bad ring-st-cancelled/30',
  grey: 'bg-st-noshow/30 text-body ring-st-noshow/50',
}

const pct = (v: number, digits = 0) => `${(v * 100).toFixed(digits)}%`

export default function ReportsPage() {
  const db = useDb()
  const toast = useToast()
  const now = useNow()
  const [params, setParams] = useSearchParams()
  const [showTable, setShowTable] = useState(false)
  const reduceMotion = useMediaQuery('(prefers-reduced-motion: reduce)')

  const presetParam = params.get('range')
  const rangeValue: RangeValue = {
    preset: isPreset(presetParam, [...PRESETS, 'custom']) ? presetParam : DEFAULT_PRESET,
    from: fromParam(params.get('from')),
    to: fromParam(params.get('to')),
  }
  const staffParam = params.get('staff') ?? ''
  const staffFilter = db.staff.find((s) => s.id === staffParam)
  const granParam = params.get('by')
  const range: DateRange = closedRange(resolveRange(rangeValue, now)) ?? { start: now, end: now }
  const days = rangeDays(range)
  const defaultGran: Granularity = days > 120 ? 'month' : days > 31 ? 'week' : 'day'
  const granularity: Granularity = granParam === 'day' || granParam === 'week' || granParam === 'month' ? granParam : defaultGran

  const update = (patch: Record<string, string | null>) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        for (const [k, v] of Object.entries(patch)) {
          if (v) next.set(k, v)
          else next.delete(k)
        }
        return next
      },
      { replace: true },
    )

  const rangeKey = `${range.start.getTime()}-${range.end.getTime()}`
  const report = useMemo(() => {
    const appointments = staffFilter ? db.appointments.filter((a) => a.staffId === staffFilter.id) : db.appointments
    const staff = staffFilter ? [staffFilter] : db.staff
    const prev = previousPeriod(range)
    return {
      prev,
      incomplete: startsBeforeData(prev, db.appointments),
      totals: compareTotals(appointments, range),
      util: utilisation(appointments, staff, range, db.settings.openingHours),
      utilPrev: utilisation(appointments, staff, prev, db.settings.openingHours),
      byStaff: utilisationByStaff(appointments, staff, range, db.settings.openingHours),
      volume: volumeSeries(appointments, range, granularity),
      mix: serviceMix(appointments, db.services, range),
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, rangeKey, staffFilter, granularity])

  const { totals, prev, incomplete } = report
  const prevLabel = formatDateRange(prev.start, prev.end)
  const empty = totals.total.current === 0
  const earliest = db.appointments.length ? fmt.date(Math.min(...db.appointments.map((a) => Date.parse(a.start)))) : 'today'

  const exportCsv = () => {
    const csv = toCsv(
      ['Period', 'Total', 'Completed', 'Cancelled', 'No Show'],
      report.volume.map((p) => [p.label, p.total, p.completed, p.cancelled, p.noShow]),
    )
    downloadCsv(`slotwise-report-${toParam(range.start)}-to-${toParam(range.end)}.csv`, csv)
    toast.success('Export ready', 'Appointment volume saved as CSV.')
  }

  return (
    <>
      <PageHeader
        title="Reports & Analytics"
        subtitle="Appointment performance and clinic insights."
        toolbar={
          <>
            <DateRangeFilter
              value={rangeValue}
              presets={[...PRESETS]}
              now={now}
              className="w-full sm:w-60"
              onChange={(v) =>
                update({
                  range: v.preset === DEFAULT_PRESET ? null : v.preset,
                  from: v.preset === 'custom' && v.from ? toParam(v.from) : null,
                  to: v.preset === 'custom' && v.to ? toParam(v.to) : null,
                  by: null,
                })
              }
            />
            <Select
              aria-label="Staff"
              value={staffParam}
              onChange={(e) => update({ staff: e.target.value || null })}
              className="w-full sm:w-48"
            >
              <option value="">All staff</option>
              {db.staff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </>
        }
        actions={
          <Button icon={<Download />} onClick={exportCsv}>
            Export CSV
          </Button>
        }
      />

      <p className="mb-3 text-xs text-muted">
        {formatDateRange(range.start, range.end)}
        {staffFilter ? `, ${staffFilter.name}` : ', all staff'}.{' '}
        {incomplete
          ? `Records only go back to ${earliest}, so there is no full earlier period to compare with.`
          : `Changes compare with the ${days} days before (${prevLabel}).`}
      </p>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <KpiTile icon={<UsersRound />} tone="violet" label="Total Appointments" incomplete={incomplete} c={totals.total} upIsGood />
        <KpiTile icon={<CalendarCheck2 />} tone="green" label="Completed" incomplete={incomplete} c={totals.completed} upIsGood />
        <KpiTile icon={<CalendarX2 />} tone="red" label="Cancelled" incomplete={incomplete} c={totals.cancelled} upIsGood={false} />
        <KpiTile icon={<UserX />} tone="grey" label="No Show" incomplete={incomplete} c={totals.noShow} upIsGood={false} />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        <Panel aria-labelledby="volume-title">
          <PanelHeader
            id="volume-title"
            title="Appointment Volume"
            subtitle={`Appointments per ${granularity}, all statuses`}
            actions={
              <>
                <Segmented
                  label="Group by"
                  size="sm"
                  value={granularity}
                  onChange={(g) => update({ by: g === defaultGran ? null : g })}
                  options={[
                    { value: 'day', label: 'Day' },
                    { value: 'week', label: 'Week' },
                    { value: 'month', label: 'Month' },
                  ]}
                />
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-pressed={showTable}
                  aria-label={showTable ? 'Show chart' : 'Show as table'}
                  title={showTable ? 'Show chart' : 'Show as table'}
                  onClick={() => setShowTable((t) => !t)}
                >
                  <Table2 />
                </Button>
              </>
            }
          />
          <div className="px-3 pt-3 pb-4 sm:px-5">
            {empty ? (
              <EmptyState icon={<CalendarX2 />} title="No appointments in this period" description="Try a longer date range." />
            ) : showTable ? (
              <VolumeTable points={report.volume} />
            ) : (
              <VolumeChart points={report.volume} animate={!reduceMotion} />
            )}
          </div>
        </Panel>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-1">
          <RingCard
            title="Cancellation Rate"
            value={totals.cancellationRate.current}
            digits={1}
            delta={totals.cancellationRate.changePoints}
            upIsGood={false}
            incomplete={incomplete}
            note={`${totals.cancelled.current} of ${totals.total.current} appointments`}
          />
          <RingCard
            title="Staff Utilisation"
            value={report.util}
            digits={0}
            delta={(report.util - report.utilPrev) * 100}
            upIsGood
            incomplete={incomplete}
            note="Booked minutes out of working minutes"
          />
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Panel aria-labelledby="util-title">
          <PanelHeader id="util-title" title="Utilisation by staff" subtitle="Booked time as a share of each person's working hours" />
          <ul className="space-y-3.5 px-5 pt-4 pb-5">
            {report.byStaff.length === 0 && <li className="text-muted">Nobody was working in this period.</li>}
            {report.byStaff.map((r) => (
              <li key={r.staff.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 sm:grid-cols-[11rem_minmax(0,1fr)_3rem]">
                <span className="flex min-w-0 items-center gap-2">
                  <Avatar name={r.staff.name} seed={r.staff.id} size="xs" />
                  <span className="truncate text-[13px] text-body">{r.staff.name}</span>
                </span>
                <Meter value={r.value} label={`${r.staff.name} utilisation`} className="col-span-2 row-start-2 sm:col-span-1 sm:row-start-auto" />
                <span className="text-right text-[13px] font-semibold text-ink" title={`${Math.round(r.booked / 60)} of ${Math.round(r.available / 60)} hours`}>
                  {pct(r.value)}
                </span>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel aria-labelledby="mix-title">
          <PanelHeader id="mix-title" title="Appointments by service" subtitle="Cancelled appointments not included" />
          <ul className="space-y-3.5 px-5 pt-4 pb-5">
            {report.mix.map((m) => {
              const max = report.mix[0]?.count || 1
              return (
                <li key={m.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 sm:grid-cols-[11rem_minmax(0,1fr)_3rem]">
                  <span className="truncate text-[13px] text-body">{m.name}</span>
                  <Meter value={m.count / max} label={`${m.name}: ${m.count}`} className="col-span-2 row-start-2 sm:col-span-1 sm:row-start-auto" />
                  <span className="text-right text-[13px] font-semibold text-ink">{m.count}</span>
                </li>
              )
            })}
          </ul>
        </Panel>
      </div>
    </>
  )
}

/* ------------------------------------------------------------- pieces */

function KpiTile({
  icon,
  tone,
  label,
  c,
  upIsGood,
  incomplete,
}: {
  incomplete: boolean
  icon: ReactNode
  tone: keyof typeof TONES
  label: string
  c: { current: number; previous: number; change: number | null }
  upIsGood: boolean
}) {
  return (
    <div className="panel p-4">
      <div className="flex items-center gap-2.5">
        <span className={cn('flex size-8 items-center justify-center rounded-lg ring-1 [&_svg]:size-4', TONES[tone])}>{icon}</span>
        <p className="text-xs font-medium text-muted">{label}</p>
      </div>
      <p className="mt-3 text-[30px] leading-none font-bold tracking-[-0.02em] text-ink [font-variant-numeric:normal]">
        {c.current.toLocaleString('en-GB')}
      </p>
      <p className="mt-2.5 flex flex-wrap items-center gap-1.5 text-xs text-muted">
        {incomplete ? (
          <span>No full earlier period to compare</span>
        ) : c.change === null ? (
          <span>None in the previous period</span>
        ) : (
          <>
            <DeltaPill value={c.change} upIsGood={upIsGood} suffix="%" />
            <span>vs previous period ({c.previous})</span>
          </>
        )}
      </p>
    </div>
  )
}

function DeltaPill({ value, upIsGood, suffix }: { value: number; upIsGood: boolean; suffix: string }) {
  const rounded = Math.round(value * 10) / 10
  const shown = suffix === '%' ? Math.round(value) : rounded
  if (shown === 0) return <span className="rounded-md bg-panel-3 px-1.5 py-0.5 font-semibold text-body">No change</span>
  const good = upIsGood ? shown > 0 : shown < 0
  const Icon = shown > 0 ? ArrowUpRight : ArrowDownRight
  return (
    <span
      className={cn(
        'inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 font-semibold',
        good ? 'bg-st-confirmed/15 text-good' : 'bg-st-cancelled/15 text-bad',
      )}
    >
      <Icon className="size-3" aria-hidden />
      {shown > 0 ? '+' : ''}
      {shown}
      {suffix === '%' ? '%' : ` ${suffix}`}
      <span className="sr-only">{good ? ', better' : ', worse'}</span>
    </span>
  )
}

/** Radial meter: one ratio against 100%, track in a lighter step of the same hue. */
function Ring({ value, label }: { value: number; label: string }) {
  const size = 76
  const stroke = 8
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const v = Math.max(0, Math.min(1, value))
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} className="shrink-0 -rotate-90">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgb(123 77 255 / 0.2)" strokeWidth={stroke} />
      {v > 0 && (
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="url(#ring-gradient)"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${Math.max(0.001, v * c)} ${c}`}
        />
      )}
      <defs>
        <linearGradient id="ring-gradient" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#b29dff" />
          <stop offset="100%" stopColor="#3d6bff" />
        </linearGradient>
      </defs>
    </svg>
  )
}

function RingCard({
  title,
  value,
  digits,
  delta,
  upIsGood,
  note,
  incomplete,
}: {
  incomplete: boolean
  title: string
  value: number
  digits: number
  delta: number
  upIsGood: boolean
  note: string
}) {
  return (
    <Panel className="p-5">
      <h2 className="text-[15px] font-semibold">{title}</h2>
      <div className="mt-3 flex items-center gap-4">
        <Ring value={value} label={`${title} ${pct(value, digits)}`} />
        <div className="min-w-0">
          <p className="text-[30px] leading-none font-bold tracking-[-0.02em] text-ink [font-variant-numeric:normal]" aria-hidden>
            {pct(value, digits)}
          </p>
          <p className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-muted">
            {incomplete ? (
              <span>No earlier period to compare</span>
            ) : (
              <>
                <DeltaPill value={delta} upIsGood={upIsGood} suffix="pp" />
                <span>vs previous</span>
              </>
            )}
          </p>
        </div>
      </div>
      <p className="mt-3 text-xs text-faint">{note}</p>
    </Panel>
  )
}

function Meter({ value, label, className }: { value: number; label: string; className?: string }) {
  const v = Math.max(0, Math.min(1, value))
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(v * 100)}
      className={cn('h-2 overflow-hidden rounded-full bg-brand/15', className)}
    >
      <div className="h-full rounded-full bg-[#8d64ff]" style={{ width: `${v * 100}%` }} />
    </div>
  )
}

function VolumeTooltip({ active, payload }: { active?: boolean; payload?: readonly { payload?: unknown }[] }) {
  const p = payload?.[0]?.payload as VolumePoint | undefined
  if (!active || !p) return null
  const rows: [string, number][] = [
    ['Completed', p.completed],
    ['Cancelled', p.cancelled],
    ['No Show', p.noShow],
  ]
  return (
    <div className="min-w-40 rounded-xl border border-line bg-panel-2 px-3 py-2.5 text-xs shadow-[var(--shadow-pop)]">
      <p className="text-muted">{formatDateRange(p.start, p.end)}</p>
      <p className="mt-1 flex items-center gap-2">
        <span className="h-0.5 w-3 rounded-full" style={{ background: SERIES }} aria-hidden />
        <span className="text-base font-bold text-ink">{p.total}</span>
        <span className="text-muted">appointments</span>
      </p>
      <dl className="mt-1.5 space-y-0.5 border-t border-line-soft pt-1.5">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4">
            <dt className="text-muted">{k}</dt>
            <dd className="font-semibold text-body">{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

function VolumeChart({ points, animate }: { points: VolumePoint[]; animate: boolean }) {
  const many = points.length > 16
  return (
    <div className="h-72 w-full" role="figure" aria-label={`Appointment volume, ${points.length} periods. Use the table button for exact numbers.`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={points} margin={{ top: 8, right: 4, bottom: 0, left: -12 }} barCategoryGap={many ? '18%' : '28%'}>
          <CartesianGrid vertical={false} stroke={GRID} strokeWidth={1} />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={{ stroke: GRID }}
            tick={{ fill: AXIS_TEXT, fontSize: 11 }}
            interval="preserveStartEnd"
            minTickGap={many ? 14 : 4}
            height={28}
          />
          <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: AXIS_TEXT, fontSize: 11 }} width={40} />
          <Tooltip content={(t) => <VolumeTooltip active={t.active} payload={t.payload} />} cursor={{ fill: 'rgb(123 77 255 / 0.08)', stroke: 'none' }} />
          <Bar
            dataKey="total"
            name="Appointments"
            fill={SERIES}
            radius={[4, 4, 0, 0]}
            maxBarSize={24}
            isAnimationActive={animate}
            activeBar={{ fill: '#a585ff' }}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

function VolumeTable({ points }: { points: VolumePoint[] }) {
  return (
    <div className="max-h-72 overflow-auto rounded-xl border border-line-soft">
      <table className="w-full text-left text-[13px]">
        <caption className="sr-only">Appointment volume by period</caption>
        <thead className="sticky top-0 bg-panel-2 text-xs text-muted">
          <tr className="[&>th]:px-3 [&>th]:py-2 [&>th]:font-semibold">
            <th scope="col">Period</th>
            <th scope="col" className="text-right">
              Total
            </th>
            <th scope="col" className="text-right">
              Completed
            </th>
            <th scope="col" className="text-right">
              Cancelled
            </th>
            <th scope="col" className="text-right">
              No Show
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line-soft/70">
          {points.map((p) => (
            <tr key={p.key} className="[&>td]:px-3 [&>td]:py-1.5">
              <th scope="row" className="px-3 py-1.5 font-normal text-body">
                {formatDateRange(p.start, p.end)}
              </th>
              <td className="text-right font-semibold text-ink">{p.total}</td>
              <td className="text-right text-body">{p.completed}</td>
              <td className="text-right text-body">{p.cancelled}</td>
              <td className="text-right text-body">{p.noShow}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
