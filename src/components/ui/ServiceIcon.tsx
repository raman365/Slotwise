import { Activity, Baby, Brain, ClipboardList, Eye, Heart, ScanFace, Stethoscope, Syringe, type LucideProps } from 'lucide-react'
import type { ComponentType } from 'react'
import type { ServiceIcon as ServiceIconName } from '../../types'

/** Lucide has no tooth, so this one is drawn to match its 24px, 2px-stroke style. */
function Tooth(props: LucideProps) {
  const { size = 24, strokeWidth = 2, className, ...rest } = props
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      {...(rest as object)}
    >
      <path d="M7.5 3C5 3 3.5 5 3.5 7.4c0 2.1.8 3.6 1.4 5 .6 1.5.9 3 1.1 4.7l.3 2.6c.1.8.8 1.3 1.6 1.3.7 0 1.3-.5 1.5-1.2l.9-3.6c.2-.8.9-1.3 1.7-1.3s1.5.5 1.7 1.3l.9 3.6c.2.7.8 1.2 1.5 1.2.8 0 1.5-.5 1.6-1.3l.3-2.6c.2-1.7.5-3.2 1.1-4.7.6-1.4 1.4-2.9 1.4-5C20.5 5 19 3 16.5 3c-1.8 0-2.6 1-4.5 1S9.3 3 7.5 3Z" />
    </svg>
  )
}

export const SERVICE_ICONS: Record<ServiceIconName, ComponentType<LucideProps>> = {
  stethoscope: Stethoscope,
  heart: Heart,
  clipboard: ClipboardList,
  tooth: Tooth,
  baby: Baby,
  face: ScanFace,
  activity: Activity,
  syringe: Syringe,
  eye: Eye,
  brain: Brain,
}

export const SERVICE_ICON_LABELS: Record<ServiceIconName, string> = {
  stethoscope: 'Stethoscope',
  heart: 'Heart',
  clipboard: 'Clipboard',
  tooth: 'Tooth',
  baby: 'Baby',
  face: 'Face scan',
  activity: 'Activity',
  syringe: 'Syringe',
  eye: 'Eye',
  brain: 'Brain',
}

export function ServiceIcon({ icon, className }: { icon: ServiceIconName; className?: string }) {
  const Icon = SERVICE_ICONS[icon]
  return <Icon className={className} aria-hidden />
}
