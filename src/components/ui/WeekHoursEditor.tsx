import { Copy } from 'lucide-react'
import type { WeekHours, Weekday } from '../../types'
import { WEEKDAYS } from '../../types'
import { timeChoices, type WeekHoursErrors } from '../../lib/staff'
import { cn } from '../../lib/cn'
import { Checkbox } from './Checkbox'
import { Select } from './Select'
import { Button } from './Button'

const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const CHOICES = timeChoices()

interface WeekHoursEditorProps {
  value: WeekHours
  onChange: (value: WeekHours) => void
  errors?: WeekHoursErrors
  /** Label for the on/off checkbox, e.g. "Works" or "Open". */
  onLabel: string
  idPrefix: string
  /** Hours used when a day is switched on. */
  defaultDay?: { start: string; end: string }
}

/** One row per weekday: a switch and start and finish times in 15-minute steps. */
export function WeekHoursEditor({
  value,
  onChange,
  errors = {},
  onLabel,
  idPrefix,
  defaultDay = { start: '09:00', end: '17:00' },
}: WeekHoursEditorProps) {
  const set = (d: Weekday, next: WeekHours[Weekday]) => onChange({ ...value, [d]: next })
  const monday = value[1]

  return (
    <div>
      <ul className="divide-y divide-line-soft/70 rounded-xl border border-line-soft">
        {WEEKDAYS.map((d) => {
          const h = value[d]
          const name = DAY_NAMES[d - 1] as string
          const err = errors[d]
          return (
            <li key={d} className="px-3 py-2">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <label className="flex w-36 cursor-pointer items-center gap-2.5">
                  <Checkbox
                    checked={!!h}
                    onChange={(e) => set(d, e.target.checked ? { ...defaultDay } : null)}
                    aria-label={`${onLabel} on ${name}`}
                  />
                  <span className={cn('text-[13px]', h ? 'font-semibold text-ink' : 'text-muted')}>{name}</span>
                </label>
                {h ? (
                  <div className="flex items-center gap-2">
                    <Select
                      aria-label={`${name} start`}
                      value={h.start}
                      onChange={(e) => set(d, { ...h, start: e.target.value })}
                      aria-invalid={err ? true : undefined}
                      aria-describedby={err ? `${idPrefix}-${d}-error` : undefined}
                      className="[&_select]:h-8 [&_select]:w-[5.75rem]"
                    >
                      {CHOICES.map((t) => (
                        <option key={t}>{t}</option>
                      ))}
                    </Select>
                    <span className="text-xs text-faint">to</span>
                    <Select
                      aria-label={`${name} finish`}
                      value={h.end}
                      onChange={(e) => set(d, { ...h, end: e.target.value })}
                      aria-invalid={err ? true : undefined}
                      aria-describedby={err ? `${idPrefix}-${d}-error` : undefined}
                      className="[&_select]:h-8 [&_select]:w-[5.75rem]"
                    >
                      {CHOICES.map((t) => (
                        <option key={t}>{t}</option>
                      ))}
                    </Select>
                  </div>
                ) : (
                  <span className="text-xs text-faint">{onLabel === 'Open' ? 'Closed' : 'Day off'}</span>
                )}
              </div>
              {err && (
                <p id={`${idPrefix}-${d}-error`} className="mt-1 text-xs text-bad sm:pl-[9.75rem]">
                  {err}
                </p>
              )}
            </li>
          )
        })}
      </ul>
      {monday && (
        <Button
          size="sm"
          variant="ghost"
          icon={<Copy />}
          className="mt-1.5"
          onClick={() => onChange({ ...value, 2: { ...monday }, 3: { ...monday }, 4: { ...monday }, 5: { ...monday } })}
        >
          Copy Monday's hours to all weekdays
        </Button>
      )}
    </div>
  )
}
