import type { PollDeadlinePreset } from '../../../queries/polls';

export const pollDeadlineOptions: readonly {
  value: PollDeadlinePreset;
  label: string;
}[] = [
  { value: '24hr', label: '24 hr' },
  { value: '3days', label: '3 days' },
  { value: 'week', label: 'One week' },
  { value: 'tripStart', label: 'Before the trip starts' },
  { value: 'custom', label: 'Custom' },
];

/** Builds a poll's fixed-day slot and deadline, allowing overnight times within the trip. @param date Selected itinerary day. @param start Start clock time. @param end End clock time. @param preset Deadline selection. @param custom Custom local datetime. @param tripStart Trip start timestamp. @param tripEnd Trip end timestamp. @param now Current time for preset calculation. @returns ISO timestamps and field errors. */
export const getPollSchedule = (
  date: string,
  start: string,
  end: string,
  preset: PollDeadlinePreset,
  custom: string,
  tripStart: string,
  tripEnd: string,
  now: number,
) => {
  const startTime = `${date}T${start}:00.000Z`;
  const finish = new Date(`${date}T${end}:00.000Z`);
  const overnight = Boolean(start && end && end < start);
  if (overnight) finish.setUTCDate(finish.getUTCDate() + 1);
  const endTime = Number.isFinite(finish.getTime()) ? finish.toISOString() : '';
  let timeError = '';
  if (
    !Number.isFinite(Date.parse(startTime)) ||
    !endTime ||
    Date.parse(endTime) <= Date.parse(startTime)
  )
    timeError = 'Choose a start time and a later end time.';
  else if (
    date < tripStart.slice(0, 10) ||
    endTime.slice(0, 10) > tripEnd.slice(0, 10)
  )
    timeError = 'Choose times within the trip dates.';
  const durations = {
    '24hr': 86400000,
    '3days': 3 * 86400000,
    week: 7 * 86400000,
  };
  let deadline: number;
  if (preset === 'custom') deadline = Date.parse(custom);
  else if (preset === 'tripStart') deadline = Date.parse(tripStart);
  else deadline = now + durations[preset];
  let deadlineError = '';
  if (!Number.isFinite(deadline) || deadline <= now)
    deadlineError = 'Choose a future voting deadline.';
  else if (
    Number.isFinite(Date.parse(startTime)) &&
    deadline >= Date.parse(startTime)
  )
    deadlineError =
      'Voting must end before this event starts. Choose an earlier deadline.';
  return {
    startTime,
    endTime,
    expiresAt: Number.isFinite(deadline)
      ? new Date(deadline).toISOString()
      : '',
    overnight,
    timeError,
    deadlineError,
  };
};

/**
 * Formats a poll deadline into its largest remaining time unit (`days`, `hours`, `minutes`, or `< 1 minute`).
 * @param expiresAt - ISO expiration timestamp for the poll.
 * @param now - Current epoch timestamp in milliseconds.
 * @returns Human-readable remaining time string (`X days`, `X hours`, `X minutes`, or `< 1 minute`).
 */
export const formatPollTimeRemaining = (
  expiresAt: string,
  now: number,
): string => {
  const remainingMs = Date.parse(expiresAt) - now;
  if (!Number.isFinite(remainingMs) || remainingMs < 60_000) {
    return '< 1 minute';
  }
  if (remainingMs < 3_600_000) {
    const minutes = Math.floor(remainingMs / 60_000);
    return `${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`;
  }
  if (remainingMs < 86_400_000) {
    const hours = Math.floor(remainingMs / 3_600_000);
    return `${hours} ${hours === 1 ? 'hour' : 'hours'}`;
  }
  const days = Math.floor(remainingMs / 86_400_000);
  return `${days} ${days === 1 ? 'day' : 'days'}`;
};
