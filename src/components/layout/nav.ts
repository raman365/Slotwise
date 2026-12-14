import {
  CalendarDays,
  CalendarPlus,
  ChartNoAxesColumn,
  LayoutDashboard,
  ListChecks,
  Settings,
  Shapes,
  UserRound,
  UsersRound,
  type LucideIcon,
} from 'lucide-react'
import type { Terms } from '../../state/DataContext'

export interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  /** Match only the exact path (for "/"). */
  end?: boolean
}

export function navItems(terms: Terms): NavItem[] {
  return [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/calendar', label: 'Calendar', icon: CalendarDays },
    { to: '/appointments', label: 'Appointments', icon: ListChecks, end: true },
    { to: '/appointments/new', label: 'Book appointment', icon: CalendarPlus },
    { to: '/patients', label: terms.people, icon: UsersRound },
    { to: '/staff', label: 'Staff', icon: UserRound },
    { to: '/services', label: 'Services', icon: Shapes },
    { to: '/reports', label: 'Reports', icon: ChartNoAxesColumn },
    { to: '/settings', label: 'Settings', icon: Settings },
  ]
}
