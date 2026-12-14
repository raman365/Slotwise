import { useMemo, useState } from 'react'
import { CalendarPlus, Clock3, MoreHorizontal, Pencil, Plus, Stethoscope, Timer, Trash2 } from 'lucide-react'
import type { Service } from '../types'
import { useData, useDb } from '../state/DataContext'
import { useToast } from '../state/Toasts'
import { useNow } from '../hooks/useNow'
import { isOpen } from '../lib/status'
import { cn } from '../lib/cn'
import { PageHeader } from '../components/layout/PageHeader'
import { Button } from '../components/ui/Button'
import { Avatar } from '../components/ui/Avatar'
import { Menu } from '../components/ui/Menu'
import { EmptyState } from '../components/ui/EmptyState'
import { ServiceIcon } from '../components/ui/ServiceIcon'
import { ConfirmDialog } from '../components/ui/ConfirmDialog'
import { ServiceFormDialog } from '../components/services/ServiceFormDialog'
import { TILE_BG } from '../components/calendar/AppointmentTile'

export default function ServicesPage() {
  const db = useDb()
  const [form, setForm] = useState<{ open: boolean; service: Service | null }>({ open: false, service: null })

  return (
    <>
      <PageHeader
        title="Services"
        subtitle="What can be booked, how long it takes and who can deliver it."
        actions={
          <Button variant="primary" icon={<Plus />} onClick={() => setForm({ open: true, service: null })}>
            Add Service
          </Button>
        }
      />
      {db.services.length === 0 ? (
        <div className="panel">
          <EmptyState
            icon={<Stethoscope />}
            title="No services yet"
            description="Add the appointment types people can book."
            action={
              <Button variant="primary" icon={<Plus />} onClick={() => setForm({ open: true, service: null })}>
                Add Service
              </Button>
            }
          />
        </div>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {db.services.map((s) => (
            <li key={s.id}>
              <ServiceCard service={s} onEdit={() => setForm({ open: true, service: s })} />
            </li>
          ))}
        </ul>
      )}
      <ServiceFormDialog open={form.open} service={form.service} onClose={() => setForm((f) => ({ ...f, open: false }))} />
    </>
  )
}

function ServiceCard({ service: s, onEdit }: { service: Service; onEdit: () => void }) {
  const db = useDb()
  const { mutate } = useData()
  const toast = useToast()
  const now = useNow()
  const [confirmDelete, setConfirmDelete] = useState(false)

  const staff = db.staff.filter((p) => p.serviceIds.includes(s.id))
  const bookable = staff.some((p) => p.active)
  const counts = useMemo(() => {
    const mine = db.appointments.filter((a) => a.serviceId === s.id)
    return {
      total: mine.length,
      upcoming: mine.filter((a) => isOpen(a.status) && new Date(a.start) >= now).length,
    }
  }, [db.appointments, s.id, now])

  const remove = async () => {
    setConfirmDelete(false)
    try {
      await mutate((r) => r.deleteService(s.id))
      toast.success('Service deleted', s.name)
    } catch (e) {
      toast.error('Cannot delete', e instanceof Error ? e.message : undefined)
    }
  }

  return (
    <article className="panel flex h-full flex-col" aria-label={s.name}>
      <div className="flex items-center gap-3 border-b border-line-soft px-5 py-4">
        <span
          className={cn('flex size-11 shrink-0 items-center justify-center rounded-xl text-tile-ink shadow-[0_8px_20px_-10px_rgb(0_0_0/0.8)]', TILE_BG[s.color])}
        >
          <ServiceIcon icon={s.icon} className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[15px] font-semibold text-ink">{s.name}</h2>
          <p className="text-xs text-muted">
            {s.durationMin} minutes{s.bufferMin ? `, then ${s.bufferMin} minute buffer` : ', no buffer'}
          </p>
        </div>
        <Menu
          label={`Actions for ${s.name}`}
          trigger={<MoreHorizontal />}
          items={[
            { label: 'Edit', icon: <Pencil />, onSelect: onEdit },
            { label: 'Book this service', icon: <CalendarPlus />, to: `/appointments/new?service=${s.id}` },
            { label: 'Delete', icon: <Trash2 />, danger: true, separated: true, onSelect: () => setConfirmDelete(true) },
          ]}
        />
      </div>

      <div className="flex flex-1 flex-col p-5">
        <p className="text-[13px] text-body">{s.description || <span className="text-faint">No description.</span>}</p>
        <dl className="mt-4 grid grid-cols-3 gap-2 text-xs">
          <div className="rounded-lg border border-line-soft px-3 py-2">
            <dt className="flex items-center gap-1 text-faint">
              <Clock3 className="size-3.5" aria-hidden /> Duration
            </dt>
            <dd className="mt-0.5 text-sm font-semibold text-ink">{s.durationMin} min</dd>
          </div>
          <div className="rounded-lg border border-line-soft px-3 py-2">
            <dt className="flex items-center gap-1 text-faint">
              <Timer className="size-3.5" aria-hidden /> Buffer
            </dt>
            <dd className="mt-0.5 text-sm font-semibold text-ink">{s.bufferMin} min</dd>
          </div>
          <div className="rounded-lg border border-line-soft px-3 py-2">
            <dt className="text-faint">Upcoming</dt>
            <dd className="mt-0.5 text-sm font-semibold text-ink">{counts.upcoming}</dd>
          </div>
        </dl>

        <div className="mt-4">
          <p className="mb-2 text-xs font-semibold text-muted">Who can deliver it</p>
          {staff.length === 0 ? (
            <p className="text-xs text-bad">Nobody yet, so it cannot be booked.</p>
          ) : (
            <ul className="space-y-1.5">
              {staff.map((p) => (
                <li key={p.id} className={cn('flex items-center gap-2 text-[13px]', !p.active && 'opacity-60')}>
                  <Avatar name={p.name} seed={p.id} size="xs" />
                  <span className="text-body">{p.name}</span>
                  {!p.active && <span className="text-[11px] text-faint">(not taking bookings)</span>}
                </li>
              ))}
            </ul>
          )}
          {staff.length > 0 && !bookable && <p className="mt-2 text-xs text-bad">Nobody active offers this, so it cannot be booked.</p>}
        </div>

        <div className="mt-auto flex justify-end pt-4">
          <Button size="sm" icon={<Pencil />} onClick={onEdit}>
            Edit
          </Button>
        </div>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title={counts.total > 0 ? `${s.name} cannot be deleted` : `Delete ${s.name}?`}
        confirmLabel={counts.total > 0 ? 'OK' : 'Delete'}
        cancelLabel={counts.total > 0 ? 'Close' : 'Keep'}
        danger={counts.total === 0}
        onClose={() => setConfirmDelete(false)}
        onConfirm={() => (counts.total > 0 ? setConfirmDelete(false) : void remove())}
      >
        {counts.total > 0 ? (
          <p>
            It has {counts.total} appointments on record. To stop new bookings, remove everyone from{' '}
            <strong className="text-ink">Who can deliver it</strong> instead.
          </p>
        ) : (
          <p>This removes the service and takes it off everyone's list. Nothing has been booked against it.</p>
        )}
      </ConfirmDialog>
    </article>
  )
}
