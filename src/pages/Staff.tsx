import { useMemo, useState } from 'react'
import { CalendarDays, CalendarPlus, Mail, MoreHorizontal, Pencil, Phone, Plus, Power, Trash2, UsersRound } from 'lucide-react'
import type { Staff } from '../types'
import { WEEKDAYS } from '../types'
import { useData, useDb, useLookups } from '../state/DataContext'
import { useToast } from '../state/Toasts'
import { useNow } from '../hooks/useNow'
import { weekBounds } from '../lib/dates'
import { availableMinutes, bookedMinutes } from '../lib/reports'
import { weeklyHours } from '../lib/staff'
import { isBlocking } from '../lib/scheduling'
import { cn } from '../lib/cn'
import { PageHeader } from '../components/layout/PageHeader'
import { Button } from '../components/ui/Button'
import { Avatar } from '../components/ui/Avatar'
import { Menu } from '../components/ui/Menu'
import { EmptyState } from '../components/ui/EmptyState'
import { ServiceIcon } from '../components/ui/ServiceIcon'
import { ConfirmDialog } from '../components/ui/ConfirmDialog'
import { StaffFormDialog } from '../components/staff/StaffFormDialog'

const DAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

const TILE_DOT: Record<string, string> = {
  mint: 'bg-tile-mint',
  lavender: 'bg-tile-lavender',
  lemon: 'bg-tile-lemon',
  sky: 'bg-tile-sky',
  peach: 'bg-tile-peach',
  rose: 'bg-tile-rose',
}

export default function StaffPage() {
  const db = useDb()
  const [form, setForm] = useState<{ open: boolean; staff: Staff | null }>({ open: false, staff: null })
  const sorted = useMemo(() => [...db.staff].sort((a, b) => Number(b.active) - Number(a.active)), [db.staff])
  const activeCount = db.staff.filter((s) => s.active).length

  return (
    <>
      <PageHeader
        title="Staff"
        subtitle={`${activeCount} taking bookings. Working hours and the services each person offers.`}
        actions={
          <Button variant="primary" icon={<Plus />} onClick={() => setForm({ open: true, staff: null })}>
            Add Staff
          </Button>
        }
      />
      {sorted.length === 0 ? (
        <div className="panel">
          <EmptyState
            icon={<UsersRound />}
            title="No staff yet"
            description="Add the people who see patients, with their hours and services."
            action={
              <Button variant="primary" icon={<Plus />} onClick={() => setForm({ open: true, staff: null })}>
                Add Staff
              </Button>
            }
          />
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-4 xl:grid-cols-2 [&>li]:min-w-0">
          {sorted.map((s) => (
            <li key={s.id}>
              <StaffCard staff={s} onEdit={() => setForm({ open: true, staff: s })} />
            </li>
          ))}
        </ul>
      )}
      <StaffFormDialog open={form.open} staff={form.staff} onClose={() => setForm((f) => ({ ...f, open: false }))} />
    </>
  )
}

function StaffCard({ staff, onEdit }: { staff: Staff; onEdit: () => void }) {
  const db = useDb()
  const { serviceById } = useLookups()
  const { mutate } = useData()
  const toast = useToast()
  const now = useNow()
  const [confirmDelete, setConfirmDelete] = useState(false)

  const week = weekBounds(now)
  const stats = useMemo(() => {
    const asActive = { ...staff, active: true }
    const available = availableMinutes([asActive], week, db.settings.openingHours)
    const booked = bookedMinutes(db.appointments, [asActive], week)
    const count = db.appointments.filter(
      (a) => a.staffId === staff.id && isBlocking(a.status) && new Date(a.start) >= week.start && new Date(a.start) <= week.end,
    ).length
    const total = db.appointments.filter((a) => a.staffId === staff.id).length
    return { util: available ? Math.min(1, booked / available) : 0, count, total }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [staff, db.appointments, db.settings.openingHours, week.start.getTime()])

  const toggleActive = async () => {
    try {
      await mutate((r) => r.saveStaff({ ...staff, active: !staff.active }))
      toast.success(staff.active ? `${staff.name} is not taking bookings` : `${staff.name} is taking bookings again`)
    } catch (e) {
      toast.error('Could not update', e instanceof Error ? e.message : undefined)
    }
  }

  const remove = async () => {
    setConfirmDelete(false)
    try {
      await mutate((r) => r.deleteStaff(staff.id))
      toast.success('Staff member removed', staff.name)
    } catch (e) {
      toast.error('Cannot delete', e instanceof Error ? e.message : undefined)
    }
  }

  const utilPct = Math.round(stats.util * 100)

  return (
    <article className={cn('panel flex h-full flex-col p-5', !staff.active && 'opacity-75')} aria-label={staff.name}>
      <header className="flex items-start gap-3.5">
        <Avatar name={staff.name} seed={staff.id} size="lg" active={staff.active} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[15px] font-semibold text-ink">{staff.name}</h2>
            {staff.active ? (
              <span className="rounded-md bg-st-confirmed/15 px-1.5 py-0.5 text-[11px] font-semibold text-good">Active</span>
            ) : (
              <span className="rounded-md bg-st-noshow/40 px-1.5 py-0.5 text-[11px] font-semibold text-muted">Not taking bookings</span>
            )}
          </div>
          <p className="text-xs text-muted">{staff.role}</p>
          <p className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-body">
            <a href={`mailto:${staff.email}`} className="inline-flex min-w-0 max-w-full items-center gap-1.5 hover:text-brand-soft">
              <Mail className="size-3.5 shrink-0 text-faint" aria-hidden />
              <span className="truncate">{staff.email}</span>
            </a>
            {staff.phone && (
              <span className="inline-flex items-center gap-1.5">
                <Phone className="size-3.5 text-faint" aria-hidden />
                {staff.phone}
              </span>
            )}
          </p>
        </div>
        <div className="flex items-center gap-1">
          <Button size="sm" icon={<Pencil />} onClick={onEdit} aria-label={`Edit ${staff.name}`}>
            <span className="max-sm:hidden">Edit</span>
          </Button>
          <Menu
            label={`More actions for ${staff.name}`}
            trigger={<MoreHorizontal />}
            items={[
              { label: 'View calendar', icon: <CalendarDays />, to: '/calendar?view=day' },
              { label: 'Book with them', icon: <CalendarPlus />, to: `/appointments/new?staff=${staff.id}` },
              {
                label: staff.active ? 'Stop taking bookings' : 'Start taking bookings',
                icon: <Power />,
                separated: true,
                onSelect: () => void toggleActive(),
              },
              { label: 'Delete', icon: <Trash2 />, danger: true, onSelect: () => setConfirmDelete(true) },
            ]}
          />
        </div>
      </header>

      <div className="mt-4">
        <p className="mb-1.5 text-xs font-semibold text-muted">
          Working hours <span className="font-normal text-faint">({weeklyHours(staff.workingHours)} hours a week)</span>
        </p>
        <ol className="grid grid-cols-7 gap-1" aria-label="Working hours by day">
          {WEEKDAYS.map((d) => {
            const h = staff.workingHours[d]
            return (
              <li
                key={d}
                className={cn(
                  'rounded-lg border px-1 py-1.5 text-center',
                  h ? 'border-brand/40 bg-brand/10' : 'border-line-soft bg-night-2/40',
                )}
              >
                <span className={cn('block text-[11px] font-semibold', h ? 'text-ink' : 'text-faint')}>{DAY_SHORT[d - 1]}</span>
                {h ? (
                  <span className="mt-0.5 block text-[10.5px] leading-tight text-body">
                    {h.start}
                    <span className="sr-only"> to </span>
                    <span className="block text-muted">{h.end}</span>
                  </span>
                ) : (
                  <span className="mt-0.5 block text-[10.5px] leading-tight text-faint">
                    Off
                    <span className="block">&nbsp;</span>
                  </span>
                )}
              </li>
            )
          })}
        </ol>
      </div>

      <div className="mt-4">
        <p className="mb-1.5 text-xs font-semibold text-muted">Services</p>
        <ul className="flex flex-wrap gap-1.5">
          {staff.serviceIds.map((id) => {
            const s = serviceById.get(id)
            if (!s) return null
            return (
              <li key={id} className="inline-flex items-center gap-1.5 rounded-full border border-line-soft bg-panel-2 py-1 pr-2.5 pl-2 text-xs text-body">
                <span className={cn('size-2 rounded-full', TILE_DOT[s.color])} aria-hidden />
                <ServiceIcon icon={s.icon} className="size-3.5 text-muted" />
                {s.name}
              </li>
            )
          })}
        </ul>
      </div>

      <div className="mt-auto grid grid-cols-3 gap-3 border-t border-line-soft pt-4 text-xs">
        <div>
          <p className="text-lg font-bold text-ink">{stats.count}</p>
          <p className="text-muted">Booked this week</p>
        </div>
        <div className="col-span-2">
          <div className="flex items-baseline justify-between">
            <p className="text-lg font-bold text-ink">{utilPct}%</p>
            <p className="text-muted">Utilisation this week</p>
          </div>
          <div
            className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-night-2"
            role="meter"
            aria-label={`${staff.name} utilisation this week`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={utilPct}
          >
            <div className="h-full rounded-full bg-gradient-to-r from-brand to-electric" style={{ width: `${utilPct}%` }} />
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title={stats.total > 0 ? `${staff.name} cannot be deleted` : `Delete ${staff.name}?`}
        confirmLabel={stats.total === 0 ? 'Delete' : staff.active ? 'Stop taking bookings' : 'OK'}
        cancelLabel={stats.total > 0 && !staff.active ? 'Close' : 'Keep'}
        danger={stats.total === 0}
        onClose={() => setConfirmDelete(false)}
        onConfirm={() => {
          if (stats.total === 0) return void remove()
          setConfirmDelete(false)
          if (staff.active) void toggleActive()
        }}
      >
        {stats.total > 0 ? (
          <p>
            {staff.name} has {stats.total} appointments on record, so they cannot be deleted. Choose{' '}
            <strong className="text-ink">Stop taking bookings</strong> instead to keep their history.
          </p>
        ) : (
          <p>This removes {staff.name} permanently. They have no appointments on record.</p>
        )}
      </ConfirmDialog>
    </article>
  )
}
