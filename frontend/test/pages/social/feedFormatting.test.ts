import { describe, expect, it } from 'vitest';
import {
  formatRelativeTime,
  formatTripDateRange,
  formatTripDuration,
  getDistinctItinerarySubtitle,
} from '../../../src/pages/social/feedFormatting';
import { computeOptimisticVote } from '../../../src/queries/itineraries';

describe('feedFormatting', () => {
  it('formats relative post timestamps across minutes, hours, days, and dates', () => {
    const now = new Date('2026-10-10T12:00:00Z');
    expect(formatRelativeTime('2026-10-10T11:59:30Z', now)).toBe('Just now');
    expect(formatRelativeTime('2026-10-10T11:45:00Z', now)).toBe('15m ago');
    expect(formatRelativeTime('2026-10-10T09:00:00Z', now)).toBe('3h ago');
    expect(formatRelativeTime('2026-10-06T12:00:00Z', now)).toBe('4d ago');
    expect(formatRelativeTime('2026-09-20T12:00:00Z', now)).toContain('20');
    expect(formatRelativeTime('2025-09-20T12:00:00Z', now)).toContain('2025');
  });

  it('formats single-day, same-month, same-year, and cross-year date ranges', () => {
    expect(formatTripDateRange('2026-10-12', '2026-10-12')).toContain('12');
    expect(formatTripDateRange('2026-10-12', '2026-10-17')).toContain(
      '12 – 17',
    );
    expect(formatTripDateRange('2026-10-29', '2026-11-03')).toContain('–');
    expect(formatTripDateRange('2026-12-29', '2027-01-03')).toContain('2027');
  });

  it('computes inclusive trip duration and rejects inverted ranges', () => {
    expect(formatTripDuration('2026-10-12', '2026-10-12')).toBe('1 day');
    expect(formatTripDuration('2026-10-12', '2026-10-17')).toBe('6 days');
    expect(formatTripDuration('2026-10-17', '2026-10-12')).toBeNull();
  });

  it('suppresses generic or duplicate itinerary subtitles', () => {
    expect(getDistinctItinerarySubtitle('Kyoto Autumn', '')).toBeNull();
    expect(
      getDistinctItinerarySubtitle('Kyoto Autumn', 'My Trip Itinerary'),
    ).toBeNull();
    expect(
      getDistinctItinerarySubtitle('Kyoto Autumn', 'Blank Itinerary'),
    ).toBeNull();
    expect(
      getDistinctItinerarySubtitle('Kyoto Autumn', 'kyoto autumn'),
    ).toBeNull();
    expect(
      getDistinctItinerarySubtitle('Kyoto Autumn', 'Temples & Food Trail'),
    ).toBe('Temples & Food Trail');
  });
});

describe('computeOptimisticVote', () => {
  it('toggles upvotes, downvotes, and cross-switches identically to the server', () => {
    expect(
      computeOptimisticVote(
        { votes: 10, hasUpvoted: false, hasDownvoted: false },
        true,
      ),
    ).toEqual({ votes: 11, hasUpvoted: true, hasDownvoted: false });

    expect(
      computeOptimisticVote(
        { votes: 11, hasUpvoted: true, hasDownvoted: false },
        true,
      ),
    ).toEqual({ votes: 10, hasUpvoted: false, hasDownvoted: false });

    expect(
      computeOptimisticVote(
        { votes: 11, hasUpvoted: true, hasDownvoted: false },
        false,
      ),
    ).toEqual({ votes: 9, hasUpvoted: false, hasDownvoted: true });

    expect(
      computeOptimisticVote(
        { votes: 9, hasUpvoted: false, hasDownvoted: true },
        true,
      ),
    ).toEqual({ votes: 11, hasUpvoted: true, hasDownvoted: false });
  });
});
