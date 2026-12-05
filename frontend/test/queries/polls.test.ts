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
  type Poll,
} from '../../src/queries/polls';
import { patchToApi, postToApi } from '../../src/utils/api';

vi.mock('../../src/utils/api', () => ({
  getFromApi: vi.fn(),
  postToApi: vi.fn(),
  patchToApi: vi.fn(),
}));

const captureCreatePoll = (client: QueryClient) => {
  let mutation: ReturnType<typeof useCreatePoll>;
  const Probe = () => {
    mutation = useCreatePoll('trip-1');
    return null;
  };
  renderToString(
    createElement(QueryClientProvider, { client }, createElement(Probe)),
  );
  return mutation!;
};

/**
 * Captures the real poll update mutation under an isolated query provider.
 * @param client - Query client scoped to the test.
 * @returns The captured update mutation.
 */
const captureUpdatePoll = (client: QueryClient) => {
  let mutation: ReturnType<typeof useUpdatePoll>;
  const Probe = () => {
    mutation = useUpdatePoll('trip-1');
    return null;
  };
  renderToString(
    createElement(QueryClientProvider, { client }, createElement(Probe)),
  );
  return mutation!;
};

/**
 * Captures the real poll close mutation under an isolated query provider.
 * @param client - Query client scoped to the test.
 * @returns The captured close mutation.
 */
const captureClosePoll = (client: QueryClient) => {
  let mutation: ReturnType<typeof useClosePoll>;
  const Probe = () => {
    mutation = useClosePoll('trip-1');
    return null;
  };
  renderToString(
    createElement(QueryClientProvider, { client }, createElement(Probe)),
  );
  return mutation!;
};

/**
 * Captures the real poll vote mutation under an isolated query provider.
 * @param client - Query client scoped to the test.
 * @returns The captured vote mutation.
 */
const captureSubmitPollVote = (client: QueryClient) => {
  let mutation: ReturnType<typeof useSubmitPollVote>;
  const Probe = () => {
    mutation = useSubmitPollVote('trip-1', 'member-1');
    return null;
  };
  renderToString(
    createElement(QueryClientProvider, { client }, createElement(Probe)),
  );
  return mutation!;
};

afterEach(() => vi.resetAllMocks());

describe('poll creation mutation', () => {
  it('adds the created poll to the cache and refreshes the feed', async () => {
    const client = new QueryClient();
    const existing: Poll = {
      _id: 'poll-existing',
      tripId: 'trip-1',
      createdBy: 'owner-1',
      question: 'Which day?',
      options: ['Friday', 'Saturday'],
      status: 'active',
      createdAt: '2026-11-30T12:00:00.000Z',
    };
    const saved: Poll = {
      ...existing,
      _id: 'poll-new',
      question: 'Which activity?',
      options: ['Museum', 'Hike'],
      optionUrls: ['https://www.tripadvisor.com/', ''],
    };
    client.setQueryData(pollsQueryKey('trip-1'), [existing]);
    vi.mocked(postToApi).mockResolvedValue(saved);
    const invalidate = vi.spyOn(client, 'invalidateQueries');

    try {
      const draft = {
        question: saved.question,
        options: saved.options,
        optionUrls: ['https://www.tripadvisor.com/', ''],
      };
      await captureCreatePoll(client).mutateAsync(draft);
      expect(postToApi).toHaveBeenCalledWith('/trip/trip-1/polls', draft);
      expect(client.getQueryData(pollsQueryKey('trip-1'))).toEqual([
        saved,
        existing,
      ]);
      expect(invalidate).toHaveBeenCalledWith({
        queryKey: pollsQueryKey('trip-1'),
      });
    } finally {
      client.clear();
    }
  });

  it('retains the existing cache and does not invalidate after a failure', async () => {
    const client = new QueryClient();
    const existing: Poll = {
      _id: 'poll-existing',
      tripId: 'trip-1',
      createdBy: 'owner-1',
      question: 'Which day?',
      options: ['Friday', 'Saturday'],
      status: 'active',
      createdAt: '2026-11-30T12:00:00.000Z',
    };
    client.setQueryData(pollsQueryKey('trip-1'), [existing]);
    vi.mocked(postToApi).mockRejectedValue(new Error('Create failed'));
    const invalidate = vi.spyOn(client, 'invalidateQueries');

    try {
      await expect(
        captureCreatePoll(client).mutateAsync({
          question: 'Which activity?',
          options: ['Museum', 'Hike'],
        }),
      ).rejects.toThrow('Create failed');
      expect(client.getQueryData(pollsQueryKey('trip-1'))).toEqual([existing]);
      expect(invalidate).not.toHaveBeenCalled();
    } finally {
      client.clear();
    }
  });
});

describe('poll update mutation', () => {
  it('replaces the matching poll and refreshes the feed', async () => {
    const client = new QueryClient();
    const existing: Poll = {
      _id: 'poll-existing',
      tripId: 'trip-1',
      createdBy: 'owner-1',
      question: 'Which day?',
      options: ['Friday', 'Saturday'],
      optionUrls: ['', ''],
      status: 'active',
      createdAt: '2026-11-30T12:00:00.000Z',
    };
    const updated: Poll = {
      ...existing,
      question: 'Which activity?',
      options: ['Museum', 'Gallery'],
      optionUrls: ['https://example.com/museum', ''],
    };
    client.setQueryData(pollsQueryKey('trip-1'), [existing]);
    vi.mocked(patchToApi).mockResolvedValue(updated);
    const invalidate = vi.spyOn(client, 'invalidateQueries');

    try {
      const draft = {
        question: updated.question,
        options: updated.options,
        optionUrls: updated.optionUrls,
      };
      await captureUpdatePoll(client).mutateAsync({
        pollId: existing._id,
        input: draft,
      });
      expect(patchToApi).toHaveBeenCalledWith(
        '/trip/trip-1/polls/poll-existing',
        draft,
      );
      expect(client.getQueryData(pollsQueryKey('trip-1'))).toEqual([updated]);
      expect(invalidate).toHaveBeenCalledWith({
        queryKey: pollsQueryKey('trip-1'),
      });
    } finally {
      client.clear();
    }
  });
});

describe('poll close mutation', () => {
  it('replaces the active poll with the server closed state', async () => {
    const client = new QueryClient();
    const active: Poll = {
      _id: 'poll-existing',
      tripId: 'trip-1',
      createdBy: 'owner-1',
      question: 'Which day?',
      options: ['Friday', 'Saturday'],
      status: 'active',
      createdAt: '2026-11-30T12:00:00.000Z',
      votes: [{ userId: 'member-1', optionIndex: 0 }],
    };
    const closed: Poll = {
      ...active,
      status: 'closed',
      closedAt: '2026-12-01T12:00:00.000Z',
    };
    client.setQueryData(pollsQueryKey('trip-1'), [active]);
    vi.mocked(patchToApi).mockResolvedValue(closed);
    const invalidate = vi.spyOn(client, 'invalidateQueries');

    try {
      await captureClosePoll(client).mutateAsync(active._id);
      expect(patchToApi).toHaveBeenCalledWith(
        '/trip/trip-1/polls/poll-existing/close',
        {},
      );
      expect(client.getQueryData(pollsQueryKey('trip-1'))).toEqual([closed]);
      expect(invalidate).toHaveBeenCalledWith({
        queryKey: pollsQueryKey('trip-1'),
      });
    } finally {
      client.clear();
    }
  });
});

describe('poll vote mutation', () => {
  it('updates the cached ballot immediately and replaces an existing selection', async () => {
    const client = new QueryClient();
    const existing: Poll = {
      _id: 'poll-existing',
      tripId: 'trip-1',
      createdBy: 'owner-1',
      question: 'Which day?',
      options: ['Friday', 'Saturday'],
      status: 'active',
      createdAt: '2026-11-30T12:00:00.000Z',
      votes: [
        { userId: 'member-1', optionIndex: 0 },
        { userId: 'member-2', optionIndex: 0 },
      ],
    };
    client.setQueryData(pollsQueryKey('trip-1'), [existing]);
    let resolveRequest!: (value: {
      poll: Poll;
      voteCounts: number[];
      totalVotes: number;
      userVote: number;
    }) => void;
    vi.mocked(postToApi).mockReturnValue(
      new Promise((resolve) => {
        resolveRequest = resolve;
      }),
    );

    try {
      const pending = captureSubmitPollVote(client).mutateAsync({
        pollId: existing._id,
        optionIndex: 1,
      });
      await vi.waitFor(() =>
        expect(
          client.getQueryData<Poll[]>(pollsQueryKey('trip-1'))?.[0].votes,
        ).toEqual([
          { userId: 'member-2', optionIndex: 0 },
          { userId: 'member-1', optionIndex: 1 },
        ]),
      );

      resolveRequest({
        poll: {
          ...existing,
          votes: [
            { userId: 'member-2', optionIndex: 0 },
            { userId: 'member-1', optionIndex: 1 },
          ],
        },
        voteCounts: [1, 1],
        totalVotes: 2,
        userVote: 1,
      });
      await pending;
    } finally {
      client.clear();
    }
  });

  it('restores the previous ballot when submission fails', async () => {
    const client = new QueryClient();
    const existing: Poll = {
      _id: 'poll-existing',
      tripId: 'trip-1',
      createdBy: 'owner-1',
      question: 'Which day?',
      options: ['Friday', 'Saturday'],
      status: 'active',
      createdAt: '2026-11-30T12:00:00.000Z',
      votes: [{ userId: 'member-1', optionIndex: 0 }],
    };
    client.setQueryData(pollsQueryKey('trip-1'), [existing]);
    vi.mocked(postToApi).mockRejectedValue(new Error('Vote failed'));

    try {
      await expect(
        captureSubmitPollVote(client).mutateAsync({
          pollId: existing._id,
          optionIndex: 1,
        }),
      ).rejects.toThrow('Vote failed');
      expect(client.getQueryData(pollsQueryKey('trip-1'))).toEqual([existing]);
    } finally {
      client.clear();
    }
  });

  it('replaces the matching poll with the server vote result', async () => {
    const client = new QueryClient();
    const existing: Poll = {
      _id: 'poll-existing',
      tripId: 'trip-1',
      createdBy: 'owner-1',
      question: 'Which day?',
      options: ['Friday', 'Saturday'],
      status: 'active',
      createdAt: '2026-11-30T12:00:00.000Z',
      votes: [],
    };
    client.setQueryData(pollsQueryKey('trip-1'), [existing]);
    vi.mocked(postToApi).mockResolvedValue({
      poll: {
        ...existing,
        votes: [{ userId: 'member-1', optionIndex: 1 }],
      },
      voteCounts: [0, 1],
      totalVotes: 1,
      userVote: 1,
    });
    const invalidate = vi.spyOn(client, 'invalidateQueries');

    try {
      await captureSubmitPollVote(client).mutateAsync({
        pollId: existing._id,
        optionIndex: 1,
      });
      expect(postToApi).toHaveBeenCalledWith(
        '/trip/trip-1/polls/poll-existing/vote',
        { optionIndex: 1 },
      );
      expect(client.getQueryData(pollsQueryKey('trip-1'))).toEqual([
        {
          ...existing,
          votes: [{ userId: 'member-1', optionIndex: 1 }],
        },
      ]);
      expect(invalidate).toHaveBeenCalledWith({
        queryKey: pollsQueryKey('trip-1'),
      });
    } finally {
      client.clear();
    }
  });
});
