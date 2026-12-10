import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  pollsQueryKey,
  useClosePoll,
  useCreatePoll,
  useSubmitPollVote,
  useUpdatePoll,
  useCancelPoll,
  useRemovePollVote,
  type Poll,
} from '../../src/queries/polls';
import fixture from '../../cypress/fixtures/polls.json';
import { deleteFromApi, patchToApi, postToApi } from '../../src/utils/api';
vi.mock('../../src/utils/api', () => ({
  getFromApi: vi.fn(),
  postToApi: vi.fn(),
  patchToApi: vi.fn(),
  deleteFromApi: vi.fn(),
}));
const poll = fixture as Poll;
/** Captures a real mutation in a query provider. @param client Isolated cache. @param hook Mutation hook. @returns Captured mutation. */
const capture = <T>(client: QueryClient, hook: () => T): T => {
  let mutation: T;
  const Probe = () => {
    mutation = hook();
    return null;
  };
  renderToString(
    createElement(QueryClientProvider, { client }, createElement(Probe)),
  );
  return mutation!;
};
afterEach(() => vi.resetAllMocks());
describe('event poll mutations', () => {
  it('publishes proposals and refreshes polls and itinerary events', async () => {
    const client = new QueryClient();
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    vi.mocked(postToApi).mockResolvedValue(poll);
    try {
      await capture(client, () => useCreatePoll(poll.tripId)).mutateAsync(poll);
      expect(postToApi).toHaveBeenCalledWith(
        `/trip/${poll.tripId}/polls`,
        poll,
      );
      expect(client.getQueryData(pollsQueryKey(poll.tripId))).toEqual([poll]);
      expect(invalidate).toHaveBeenCalledWith({ queryKey: ['events'] });
      expect(invalidate).toHaveBeenCalledWith({
        queryKey: pollsQueryKey(poll.tripId),
      });
    } finally {
      client.clear();
    }
  });
  it('preserves cached data when publishing fails', async () => {
    const client = new QueryClient();
    client.setQueryData(pollsQueryKey(poll.tripId), [poll]);
    vi.mocked(postToApi).mockRejectedValue(new Error('Offline'));
    try {
      await expect(
        capture(client, () => useCreatePoll(poll.tripId)).mutateAsync(poll),
      ).rejects.toThrow('Offline');
      expect(client.getQueryData(pollsQueryKey(poll.tripId))).toEqual([poll]);
    } finally {
      client.clear();
    }
  });
  it('saves a stable option ID and uses authoritative server ballots', async () => {
    const client = new QueryClient();
    const voted = {
      ...poll,
      votes: [{ userId: 'viewer', optionId: poll.options[1]._id }],
    };
    vi.mocked(postToApi).mockResolvedValue(voted);
    try {
      await capture(client, () => useSubmitPollVote(poll.tripId)).mutateAsync({
        pollId: poll._id,
        optionId: poll.options[1]._id,
      });
      expect(postToApi).toHaveBeenCalledWith(
        `/trip/${poll.tripId}/polls/${poll._id}/vote`,
        { optionId: poll.options[1]._id },
      );
      expect(client.getQueryData(pollsQueryKey(poll.tripId))).toEqual([voted]);
    } finally {
      client.clear();
    }
  });
  it('refreshes stale deadline results after a rejected vote without changing the ballot', async () => {
    const client = new QueryClient();
    client.setQueryData(pollsQueryKey(poll.tripId), [poll]);
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    vi.mocked(postToApi).mockRejectedValue(new Error('Voting ended'));
    try {
      await expect(
        capture(client, () => useSubmitPollVote(poll.tripId)).mutateAsync({
          pollId: poll._id,
          optionId: poll.options[0]._id,
        }),
      ).rejects.toThrow('Voting ended');
      expect(invalidate).toHaveBeenCalledWith({
        queryKey: pollsQueryKey(poll.tripId),
      });
      expect(client.getQueryData(pollsQueryKey(poll.tripId))).toEqual([poll]);
    } finally {
      client.clear();
    }
  });
  it('refreshes events after closing and preserves the event link', async () => {
    const client = new QueryClient();
    const closed = {
      ...poll,
      status: 'closed',
      eventId: 'generated-event',
      winningOptionId: poll.options[0]._id,
    };
    vi.mocked(patchToApi).mockResolvedValue(closed);
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    try {
      await capture(client, () => useClosePoll(poll.tripId)).mutateAsync(
        poll._id,
      );
      expect(client.getQueryData(pollsQueryKey(poll.tripId))).toEqual([closed]);
      expect(invalidate).toHaveBeenCalledWith({ queryKey: ['events'] });
    } finally {
      client.clear();
    }
  });
  it('updates and cancels via the trip-scoped API', async () => {
    const client = new QueryClient();
    vi.mocked(patchToApi).mockResolvedValue(poll);
    try {
      await capture(client, () => useUpdatePoll(poll.tripId)).mutateAsync({
        pollId: poll._id,
        input: poll,
      });
      expect(patchToApi).toHaveBeenCalledWith(
        `/trip/${poll.tripId}/polls/${poll._id}`,
        poll,
      );
      await capture(client, () => useCancelPoll(poll.tripId)).mutateAsync(
        poll._id,
      );
      expect(patchToApi).toHaveBeenCalledWith(
        `/trip/${poll.tripId}/polls/${poll._id}/cancel`,
        {},
      );
    } finally {
      client.clear();
    }
  });
});

it('removes a vote optimistically before the server responds', async () => {
  const client = new QueryClient();
  const voted = {
    ...poll,
    votes: [{ userId: 'member', optionId: poll.options[0]._id }],
  };
  client.setQueryData(pollsQueryKey(poll.tripId), [voted]);
  let resolve!: (poll: Poll) => void;
  vi.mocked(deleteFromApi).mockReturnValue(
    new Promise((done) => {
      resolve = done;
    }),
  );
  try {
    const pending = capture(client, () =>
      useRemovePollVote(poll.tripId, 'member'),
    ).mutateAsync(poll._id);
    await vi.waitFor(() =>
      expect(
        client.getQueryData<Poll[]>(pollsQueryKey(poll.tripId))?.[0].votes,
      ).toEqual([]),
    );
    resolve({ ...voted, votes: [] });
    await pending;
    expect(deleteFromApi).toHaveBeenCalledWith(
      `/trip/${poll.tripId}/polls/${poll._id}/vote`,
    );
  } finally {
    client.clear();
  }
});
it('restores a ballot if removing it fails', async () => {
  const client = new QueryClient();
  const voted = {
    ...poll,
    votes: [{ userId: 'member', optionId: poll.options[0]._id }],
  };
  client.setQueryData(pollsQueryKey(poll.tripId), [voted]);
  vi.mocked(deleteFromApi).mockRejectedValue(new Error('Offline'));
  try {
    await expect(
      capture(client, () =>
        useRemovePollVote(poll.tripId, 'member'),
      ).mutateAsync(poll._id),
    ).rejects.toThrow('Offline');
    expect(client.getQueryData(pollsQueryKey(poll.tripId))).toEqual([voted]);
  } finally {
    client.clear();
  }
});
