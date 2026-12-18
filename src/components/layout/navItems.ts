import {
  Gamepad2,
  BarChart3,
  CalendarRange,
  ClipboardCheck,
  LayoutDashboard,
  Timer,
  type LucideIcon,
} from 'lucide-react';
import { SUBJECT_SECTIONS } from '@/features/subjects/subjectSections';

export interface NavItem {
  to: string;
  label: string;
  shortLabel: string;
  icon: LucideIcon;
  end?: boolean;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Study',
    items: [
      { to: '/', label: 'Dashboard', shortLabel: 'Home', icon: LayoutDashboard, end: true },
      { to: '/timer', label: 'Focus Timer', shortLabel: 'Timer', icon: Timer },
      { to: '/study-plan', label: 'Study Plan', shortLabel: 'Plan', icon: CalendarRange },
      { to: '/mocks', label: 'Mock Tests', shortLabel: 'Mocks', icon: ClipboardCheck },
      { to: '/games', label: 'Games', shortLabel: 'Games', icon: Gamepad2 },
      { to: '/progress', label: 'Progress', shortLabel: 'Progress', icon: BarChart3 },
    ],
  },
  {
    label: 'Subjects',
    items: SUBJECT_SECTIONS.map((section) => ({
      to: `/subjects/${section.slug}`,
      label: section.navLabel,
      shortLabel: section.shortLabel,
      icon: section.icon,
    })),
  },
];

export const NAV_ITEMS: NavItem[] = NAV_GROUPS.flatMap((group) => group.items);

/** The bottom bar keeps the six main destinations. Subjects open from the Dashboard strip. */
export const MOBILE_NAV_ITEMS: NavItem[] = NAV_GROUPS[0].items;

export function pageTitle(pathname: string): string {
  const found = NAV_ITEMS.find((item) => (item.end ? pathname === item.to : pathname.startsWith(item.to)));
  return found?.label ?? 'Study Tracker';
}
