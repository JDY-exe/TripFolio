import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  pollsQueryKey,
  useCreatePoll,
  type Poll,
} from '../../src/queries/polls';
import { postToApi } from '../../src/utils/api';

vi.mock('../../src/utils/api', () => ({
  getFromApi: vi.fn(),
  postToApi: vi.fn(),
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
