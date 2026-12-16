import { useId } from 'react'
import type { ID, Staff } from '../../types'
import { Avatar } from '../ui/Avatar'
import { Checkbox } from '../ui/Checkbox'
import { ButtonLink } from '../ui/Button'

interface StaffFilterProps {
  staff: Staff[]
  hidden: ID[]
  onChange: (hidden: ID[]) => void
}

/** Checkbox list of staff whose diaries are shown on the calendar. */
export function StaffFilter({ staff, hidden, onChange }: StaffFilterProps) {
  const headingId = useId()
  const shown = staff.filter((s) => !hidden.includes(s.id))
  const allShown = shown.length === staff.length

  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 id={headingId} className="text-[15px] font-semibold">
          Staff
        </h2>
        <button
          type="button"
          onClick={() => onChange(allShown ? staff.map((s) => s.id) : [])}
          className="rounded-md px-1.5 py-0.5 text-xs font-medium text-accent hover:text-accent-hover hover:underline"
        >
          {allShown ? 'Clear all' : 'Show all'}
        </button>
      </div>
      <ul aria-labelledby={headingId} className="space-y-0.5">
        {staff.map((s) => {
          const checked = !hidden.includes(s.id)
          const id = `staff-filter-${s.id}`
          return (
            <li key={s.id}>
              <label
                htmlFor={id}
                className="flex cursor-pointer items-center gap-2.5 rounded-lg px-1.5 py-1.5 hover:bg-surface-2"
              >
                <Avatar name={s.name} size="sm" active={checked && shown.length === 1} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12.5px] font-medium text-ink">{s.name}</span>
                  <span className="block truncate text-[11px] text-muted">{s.role}</span>
                </span>
                <Checkbox
                  id={id}
                  checked={checked}
                  onChange={() => onChange(checked ? [...hidden, s.id] : hidden.filter((h) => h !== s.id))}
                />
              </label>
            </li>
          )
        })}
      </ul>
      <ButtonLink to="/staff" size="sm" variant="secondary" className="mt-3 w-full">
        See all staff
      </ButtonLink>
    </div>
  )
}
