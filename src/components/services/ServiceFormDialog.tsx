import { useEffect, useRef, useState } from 'react'
import { Check } from 'lucide-react'
import { z } from 'zod'
import type { Service, ServiceIcon as ServiceIconName, TileColor } from '../../types'
import { TILE_COLORS } from '../../types'
import { useData, useDb } from '../../state/DataContext'
import { useToast } from '../../state/Toasts'
import { cn } from '../../lib/cn'
import { Dialog } from '../ui/Dialog'
import { Button } from '../ui/Button'
import { Field, fieldAria, Input, Textarea } from '../ui/Field'
import { Select } from '../ui/Select'
import { Checkbox } from '../ui/Checkbox'
import { Avatar } from '../ui/Avatar'
import { SERVICE_ICON_LABELS, SERVICE_ICONS } from '../ui/ServiceIcon'
import { TILE_BG } from '../calendar/AppointmentTile'

const DURATIONS = [10, 15, 20, 30, 40, 45, 60, 75, 90, 120]
const BUFFERS = [0, 5, 10, 15, 20, 30]
const COLOR_NAMES: Record<TileColor, string> = {
  mint: 'Mint',
  lavender: 'Lavender',
  lemon: 'Lemon',
  sky: 'Sky',
  peach: 'Peach',
  rose: 'Rose',
}
const ICONS = Object.keys(SERVICE_ICONS) as ServiceIconName[]

const schema = z.object({
  name: z.string().trim().min(1, 'Enter a service name').max(60, 'Keep the name under 60 characters'),
  description: z.string().trim().max(200, 'Keep the description under 200 characters'),
})

interface ServiceFormDialogProps {
  open: boolean
  service: Service | null
  onClose: () => void
}

export function ServiceFormDialog({ open, service, onClose }: ServiceFormDialogProps) {
  const db = useDb()
  const { mutate } = useData()
  const toast = useToast()
  const first = useRef<HTMLInputElement>(null)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [durationMin, setDuration] = useState(30)
  const [bufferMin, setBuffer] = useState(db.settings.defaultBufferMin)
  const [color, setColor] = useState<TileColor>('lavender')
  const [icon, setIcon] = useState<ServiceIconName>('stethoscope')
  const [staffIds, setStaffIds] = useState<string[]>([])
  const [errors, setErrors] = useState<{ name?: string; description?: string; staff?: string }>({})
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setName(service?.name ?? '')
    setDescription(service?.description ?? '')
    setDuration(service?.durationMin ?? 30)
    setBuffer(service?.bufferMin ?? db.settings.defaultBufferMin)
    setColor(service?.color ?? 'lavender')
    setIcon(service?.icon ?? 'stethoscope')
    setStaffIds(service ? db.staff.filter((s) => s.serviceIds.includes(service.id)).map((s) => s.id) : [])
    setErrors({})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, service])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const parsed = schema.safeParse({ name, description })
    const next: typeof errors = {}
    if (!parsed.success) for (const i of parsed.error.issues) next[i.path[0] as 'name' | 'description'] ??= i.message
    const clash = db.services.find((s) => s.id !== service?.id && s.name.trim().toLowerCase() === name.trim().toLowerCase())
    if (clash) next.name = 'A service with this name already exists'
    if (staffIds.length === 0) next.staff = 'Choose at least one person, otherwise nobody can book it'
    setErrors(next)
    if (!parsed.success || Object.keys(next).length) {
      if (next.name) first.current?.focus()
      return
    }
    setSaving(true)
    try {
      const saved = await mutate(async (r) => {
        const s = await r.saveService({ id: service?.id, ...parsed.data, durationMin, bufferMin, color, icon })
        await r.setServiceStaff(s.id, staffIds)
        return s
      })
      toast.success(service ? 'Changes saved' : 'Service added', saved.name)
      onClose()
    } catch (err) {
      toast.error('Could not save', err instanceof Error ? err.message : undefined)
    } finally {
      setSaving(false)
    }
  }

  const PreviewIcon = SERVICE_ICONS[icon]

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={service ? `Edit ${service.name}` : 'Add service'}
      description="Duration, buffer and who can deliver it decide which times are offered."
      placement="right"
      initialFocus={first}
      className="sm:max-w-lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="service-form" variant="primary" disabled={saving}>
            {saving ? 'Saving...' : service ? 'Save Changes' : 'Add Service'}
          </Button>
        </>
      }
    >
      <form id="service-form" noValidate onSubmit={submit} className="space-y-4 px-5 pb-5">
        <div className="flex items-center gap-3 rounded-xl border border-line-soft bg-night-2/50 p-3" aria-hidden>
          <div className={cn('flex h-14 flex-1 flex-col justify-center rounded-lg px-3 text-tile-ink', TILE_BG[color])}>
            <p className="flex items-center gap-1.5 text-[12px] font-bold">
              <PreviewIcon className="size-3.5" />
              {name.trim() || 'Service name'}
            </p>
            <p className="text-[11px] opacity-75">
              09:00-{String(9 + Math.floor(durationMin / 60)).padStart(2, '0')}:{String(durationMin % 60).padStart(2, '0')}
            </p>
          </div>
          {bufferMin > 0 && (
            <div className="flex h-14 w-16 items-center justify-center rounded-lg border border-dashed border-line-strong text-center text-[10.5px] leading-tight text-muted">
              {bufferMin} min
              <br />
              buffer
            </div>
          )}
        </div>

        <Field label="Name" htmlFor="svc-name" error={errors.name}>
          <Input
            ref={first}
            {...fieldAria('svc-name', errors.name)}
            value={name}
            onChange={(e) => {
              setName(e.target.value)
              if (errors.name) setErrors((er) => ({ ...er, name: undefined }))
            }}
          />
        </Field>
        <Field label="Description" htmlFor="svc-description" error={errors.description} optional hint="Shown on the online booking page.">
          <Textarea
            {...fieldAria('svc-description', errors.description, true)}
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Duration" htmlFor="svc-duration">
            <Select id="svc-duration" value={durationMin} onChange={(e) => setDuration(Number(e.target.value))} className="w-full">
              {(DURATIONS.includes(durationMin) ? DURATIONS : [...DURATIONS, durationMin].sort((a, b) => a - b)).map((d) => (
                <option key={d} value={d}>
                  {d} minutes
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Buffer after" htmlFor="svc-buffer" hint="Time to tidy up before the next booking.">
            <Select
              id="svc-buffer"
              aria-describedby="svc-buffer-hint"
              value={bufferMin}
              onChange={(e) => setBuffer(Number(e.target.value))}
              className="w-full"
            >
              {(BUFFERS.includes(bufferMin) ? BUFFERS : [...BUFFERS, bufferMin].sort((a, b) => a - b)).map((b) => (
                <option key={b} value={b}>
                  {b === 0 ? 'No buffer' : `${b} minutes`}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <fieldset>
          <legend className="label">Colour</legend>
          <div className="flex flex-wrap gap-2">
            {TILE_COLORS.map((c) => (
              <label
                key={c}
                title={COLOR_NAMES[c]}
                className={cn(
                  'relative flex size-9 cursor-pointer items-center justify-center rounded-full ring-offset-2 ring-offset-panel transition-shadow',
                  TILE_BG[c],
                  color === c ? 'ring-2 ring-brand-soft' : 'hover:ring-2 hover:ring-line-strong',
                  'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-4 has-[:focus-visible]:outline-brand-soft',
                )}
              >
                <input type="radio" name="svc-color" className="sr-only" checked={color === c} onChange={() => setColor(c)} />
                <span className="sr-only">{COLOR_NAMES[c]}</span>
                {color === c && <Check className="size-4 text-tile-ink" strokeWidth={3} aria-hidden />}
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className="label">Icon</legend>
          <div className="grid grid-cols-5 gap-2">
            {ICONS.map((i) => {
              const Icon = SERVICE_ICONS[i]
              return (
                <label
                  key={i}
                  title={SERVICE_ICON_LABELS[i]}
                  className={cn(
                    'flex h-10 cursor-pointer items-center justify-center rounded-lg border transition-colors',
                    icon === i ? 'border-brand-soft bg-brand/20 text-ink' : 'border-line-soft text-muted hover:border-line-strong hover:text-ink',
                    'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand-soft',
                  )}
                >
                  <input type="radio" name="svc-icon" className="sr-only" checked={icon === i} onChange={() => setIcon(i)} />
                  <span className="sr-only">{SERVICE_ICON_LABELS[i]}</span>
                  <Icon className="size-[18px]" aria-hidden />
                </label>
              )
            })}
          </div>
        </fieldset>

        <fieldset aria-describedby={errors.staff ? 'svc-staff-error' : undefined}>
          <legend className="label">Who can deliver it</legend>
          <div className="space-y-1.5">
            {db.staff.map((s) => (
              <label key={s.id} className="flex cursor-pointer items-center gap-3 rounded-lg border border-line-soft px-3 py-2 hover:border-line-strong">
                <Checkbox
                  checked={staffIds.includes(s.id)}
                  onChange={(e) => {
                    setStaffIds((ids) => (e.target.checked ? [...ids, s.id] : ids.filter((id) => id !== s.id)))
                    setErrors((er) => ({ ...er, staff: undefined }))
                  }}
                />
                <Avatar name={s.name} seed={s.id} size="xs" />
                <span className="min-w-0 flex-1 text-[13px] text-body">
                  {s.name} <span className="text-xs text-faint">{s.role}</span>
                </span>
                {!s.active && <span className="text-[11px] text-faint">Not taking bookings</span>}
              </label>
            ))}
          </div>
          {errors.staff && (
            <p id="svc-staff-error" className="mt-1 text-xs text-bad">
              {errors.staff}
            </p>
          )}
        </fieldset>
      </form>
    </Dialog>
  )
}
