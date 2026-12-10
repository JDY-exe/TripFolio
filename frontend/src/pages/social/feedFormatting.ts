const fullDateFormatter = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
});

const monthDayFormatter = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});

const DAY_MS = 24 * 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;

const GENERIC_ITINERARY_TITLES = new Set([
  'my trip itinerary',
  'blank itinerary',
]);

/**
 * Formats an ISO timestamp as a readable full calendar date in UTC.
 * @param isoDate - ISO-formatted date string.
 * @returns Formatted full date, or an empty string when invalid.
 */
export const formatFullDate = (isoDate: string): string => {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '';
  return fullDateFormatter.format(date);
};

/**
 * Formats a post timestamp as a concise social-feed relative time label.
 * Falls back to a calendar date once the post is at least a week old or in the future.
 *
 * @param isoDate - ISO-formatted creation timestamp.
 * @param now - Reference clock used for deterministic formatting and tests.
 * @returns A relative time string such as `2h ago`, `3d ago`, or `Oct 1`.
 */
export const formatRelativeTime = (
  isoDate: string,
  now: Date = new Date(),
): string => {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '';

  const diffMs = now.getTime() - date.getTime();
  if (diffMs < 0) return fullDateFormatter.format(date);
  if (diffMs < MINUTE_MS) return 'Just now';
  if (diffMs < HOUR_MS) return `${Math.floor(diffMs / MINUTE_MS)}m ago`;
  if (diffMs < DAY_MS) return `${Math.floor(diffMs / HOUR_MS)}h ago`;
  if (diffMs < 7 * DAY_MS) return `${Math.floor(diffMs / DAY_MS)}d ago`;

  if (date.getUTCFullYear() === now.getUTCFullYear()) {
    return monthDayFormatter.format(date);
  }
  return fullDateFormatter.format(date);
};

/**
 * Formats a trip's start and end dates into a compact, scannable UTC date range.
 * Omits duplicate month or year tokens when both dates share them.
 *
 * @param startDate - ISO-formatted trip start date.
 * @param endDate - ISO-formatted trip end date.
 * @returns A concise date range such as `Oct 12 – 17, 2026` or `Dec 29, 2026 – Jan 3, 2027`.
 */
export const formatTripDateRange = (
  startDate: string,
  endDate: string,
): string => {
  const start = new Date(startDate);
  const end = new Date(endDate);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return '';

  const sameYear = start.getUTCFullYear() === end.getUTCFullYear();
  const sameMonth = sameYear && start.getUTCMonth() === end.getUTCMonth();
  const sameDay = sameMonth && start.getUTCDate() === end.getUTCDate();

  if (sameDay) return fullDateFormatter.format(start);
  if (sameMonth) {
    return `${monthDayFormatter.format(start)} – ${end.getUTCDate()}, ${end.getUTCFullYear()}`;
  }
  if (sameYear) {
    return `${monthDayFormatter.format(start)} – ${fullDateFormatter.format(end)}`;
  }
  return `${fullDateFormatter.format(start)} – ${fullDateFormatter.format(end)}`;
};

/**
 * Computes the inclusive trip length in days from UTC calendar dates.
 * @param startDate - ISO-formatted trip start date.
 * @param endDate - ISO-formatted trip end date.
 * @returns A human-readable duration such as `1 day` or `6 days`, or null when invalid.
 */
export const formatTripDuration = (
  startDate: string,
  endDate: string,
): string | null => {
  const start = new Date(startDate);
  const end = new Date(endDate);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return null;

  const startUtc = Date.UTC(
    start.getUTCFullYear(),
    start.getUTCMonth(),
    start.getUTCDate(),
  );
  const endUtc = Date.UTC(
    end.getUTCFullYear(),
    end.getUTCMonth(),
    end.getUTCDate(),
  );
  if (endUtc < startUtc) return null;

  const days = Math.round((endUtc - startUtc) / DAY_MS) + 1;
  return `${days} ${days === 1 ? 'day' : 'days'}`;
};

/**
 * Returns an itinerary subtitle only when it adds meaning beyond the trip title.
 * Filters out empty strings, generic defaults, and duplicates of the trip name.
 *
 * @param tripName - Primary trip name displayed as the card heading.
 * @param itineraryTitle - Optional itinerary title from the API.
 * @returns Trimmed subtitle text, or null when redundant.
 */
export const getDistinctItinerarySubtitle = (
  tripName: string,
  itineraryTitle?: string,
): string | null => {
  const trimmedTitle = itineraryTitle?.trim() ?? '';
  if (!trimmedTitle) return null;

  const normalized = trimmedTitle.toLowerCase();
  if (GENERIC_ITINERARY_TITLES.has(normalized)) return null;
  if (normalized === tripName.trim().toLowerCase()) return null;

  return trimmedTitle;
};
