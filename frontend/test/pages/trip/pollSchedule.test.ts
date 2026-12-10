import { describe, expect, it } from 'vitest';
import {
  formatPollTimeRemaining,
  getPollSchedule,
} from '../../../src/pages/trip/polls/pollSchedule';
const now = Date.parse('2030-03-01T12:00:00Z');
describe('day-bound poll schedules', () => {
  it('anchors clock times to the selected itinerary day', () => {
    const result = getPollSchedule(
      '2030-04-02',
      '18:00',
      '19:30',
      '24hr',
      '',
      '2030-04-01',
      '2030-04-05',
      now,
    );
    expect(result.startTime).toBe('2030-04-02T18:00:00.000Z');
    expect(result.endTime).toBe('2030-04-02T19:30:00.000Z');
    expect(result.timeError).toBe('');
  });
  it('calculates all relative presets and trip-start closure', () => {
    for (const [preset, days] of [
      ['24hr', 1],
      ['3days', 3],
      ['week', 7],
    ] as const) {
      expect(
        Date.parse(
          getPollSchedule(
            '2030-04-02',
            '18:00',
            '19:30',
            preset,
            '',
            '2030-04-01',
            '2030-04-05',
            now,
          ).expiresAt,
        ),
      ).toBe(now + days * 86400000);
    }
    expect(
      getPollSchedule(
        '2030-04-02',
        '18:00',
        '19:30',
        'tripStart',
        '',
        '2030-04-01',
        '2030-04-05',
        now,
      ).expiresAt,
    ).toBe('2030-04-01T00:00:00.000Z');
  });
  it('supports custom local deadlines and validates presets against the event', () => {
    expect(
      getPollSchedule(
        '2030-04-02',
        '18:00',
        '19:30',
        'custom',
        '2030-03-31T12:00',
        '2030-04-01',
        '2030-04-05',
        now,
      ).expiresAt,
    ).toBe(new Date('2030-03-31T12:00').toISOString());
    expect(
      getPollSchedule(
        '2030-04-02',
        '18:00',
        '19:30',
        'week',
        '',
        '2030-04-01',
        '2030-04-05',
        Date.parse('2030-04-01'),
      ).deadlineError,
    ).toContain('before this event');
    expect(
      getPollSchedule(
        '2030-04-02',
        '18:00',
        '19:30',
        'custom',
        '',
        '2030-04-01',
        '2030-04-05',
        now,
      ).deadlineError,
    ).toContain('future');
  });
  it('allows overnight times but prevents leaving the trip', () => {
    const result = getPollSchedule(
      '2030-04-02',
      '23:00',
      '01:00',
      '24hr',
      '',
      '2030-04-01',
      '2030-04-05',
      now,
    );
    expect(result.endTime).toBe('2030-04-03T01:00:00.000Z');
    expect(result.overnight).toBe(true);
    expect(
      getPollSchedule(
        '2030-04-05',
        '23:00',
        '01:00',
        '24hr',
        '',
        '2030-04-01',
        '2030-04-05',
        now,
      ).timeError,
    ).toContain('trip dates');
    expect(
      getPollSchedule(
        '2030-04-02',
        '18:00',
        '18:00',
        '24hr',
        '',
        '2030-04-01',
        '2030-04-05',
        now,
      ).timeError,
    ).toContain('later end time');
  });

  it('formats remaining voting time in days, hours, minutes, or < 1 minute', () => {
    expect(
      formatPollTimeRemaining(
        new Date(now + 5 * 86_400_000).toISOString(),
        now,
      ),
    ).toBe('5 days');
    expect(
      formatPollTimeRemaining(new Date(now + 86_400_000).toISOString(), now),
    ).toBe('1 day');
    expect(
      formatPollTimeRemaining(new Date(now + 6 * 3_600_000).toISOString(), now),
    ).toBe('6 hours');
    expect(
      formatPollTimeRemaining(new Date(now + 3_600_000).toISOString(), now),
    ).toBe('1 hour');
    expect(
      formatPollTimeRemaining(new Date(now + 42 * 60_000).toISOString(), now),
    ).toBe('42 minutes');
    expect(
      formatPollTimeRemaining(new Date(now + 60_000).toISOString(), now),
    ).toBe('1 minute');
    expect(
      formatPollTimeRemaining(new Date(now + 59_000).toISOString(), now),
    ).toBe('< 1 minute');
    expect(formatPollTimeRemaining('invalid', now)).toBe('< 1 minute');
  });
});
