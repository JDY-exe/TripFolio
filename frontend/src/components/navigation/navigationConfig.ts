import {
  Archive,
  CalendarDays,
  CircleDollarSign,
  Globe2,
  Images,
  Luggage,
  ListChecks,
  Settings,
  Truck,
  UserRound,
} from 'lucide-react';
import type { BottomNavItem } from './BottomNav';

/** Sections displayed within a selected trip without changing the route. */
export type TripSection =
  'itinerary' | 'ledger' | 'logistics' | 'album' | 'polls' | 'settings';

/** Top-level application destinations displayed in the default bottom nav. */
export const topLevelNavItems = [
  { value: '/social', label: 'Social', icon: Globe2 },
  { value: '/my-trips', label: 'My Trips', icon: Luggage },
  { value: '/archived-trips', label: 'Archived', icon: Archive },
  { value: '/profile', label: 'Profile', icon: UserRound },
] as const satisfies readonly BottomNavItem[];

/** Locally controlled views displayed while an individual trip is selected. */
export const tripNavItems = [
  { value: 'settings', label: 'Settings', icon: Settings },
  { value: 'itinerary', label: 'Itinerary', icon: CalendarDays },
  { value: 'ledger', label: 'Ledger', icon: CircleDollarSign },
  { value: 'logistics', label: 'Logistics', icon: Truck },
  { value: 'polls', label: 'Polls', icon: ListChecks },
  { value: 'album', label: 'Album', icon: Images },
] as const satisfies readonly BottomNavItem[];

/**
 * Resolves the selected top-level navigation value for the current URL.
 *
 * It matches known destination prefixes and falls back to My Trips when a URL
 * does not correspond to a top-level item, such as the selected-trip route.
 *
 * @param pathname - Current browser location pathname.
 * @returns The value of the matching top-level navigation item.
 */
export function getTopLevelNavValue(pathname: string): string {
  return (
    topLevelNavItems.find(
      (item) =>
        pathname === item.value || pathname.startsWith(`${item.value}/`),
    )?.value ?? '/my-trips'
  );
}
