import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getFromApi, patchToApi, postToApi } from '../utils/api';

export interface Poll {
  _id: string;
  tripId: string;
  createdBy: string;
  question: string;
  options: string[];
  optionUrls?: string[];
  status: 'active' | 'closed';
  expiresAt?: string;
  closedAt?: string;
  createdAt: string;
  votes?: Array<{
    userId: string;
    optionIndex: number;
  }>;
}

export interface SubmitPollVoteResponse {
  poll: Poll;
  voteCounts: number[];
  totalVotes: number;
  userVote?: number;
}

export interface CreatePollInput {
  question: string;
  options: string[];
  optionUrls?: string[];
  expiresAt?: string;
}

/**
 * Builds the cache key for one trip's active polls.
 * @param tripId - Trip whose polls are cached.
 * @returns The trip-specific poll query key.
 */
export const pollsQueryKey = (tripId: string) => ['polls', tripId] as const;

/**
 * Loads active polls for an individual trip.
 * @param tripId - Trip identifier; fetching is disabled when absent.
 * @returns The poll query with loading, error, and retry state.
 */
export const usePolls = (tripId?: string) =>
  useQuery({
    queryKey: pollsQueryKey(tripId ?? ''),
    queryFn: async () => {
      const polls = await getFromApi<Poll[]>(`/trip/${tripId}/polls`);
      if (!Array.isArray(polls)) {
        throw new Error('Expected an array of polls.');
      }
      return polls;
    },
    enabled: Boolean(tripId),
  });

/**
 * Creates a poll and updates the trip's cached poll feed immediately.
 * @param tripId - Trip receiving the poll.
 * @returns A mutation accepting a validated poll draft.
 */
export const useCreatePoll = (tripId: string) => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: CreatePollInput) =>
      postToApi<Poll, CreatePollInput>(`/trip/${tripId}/polls`, input),
    onSuccess: async (poll) => {
      client.setQueryData<Poll[]>(pollsQueryKey(tripId), (current) => [
        poll,
        ...(current ?? []).filter((item) => item._id !== poll._id),
      ]);
      await client.invalidateQueries({ queryKey: pollsQueryKey(tripId) });
    },
    retry: 0,
  });
};

/**
 * Updates an active poll and synchronizes the cached poll feed.
 * @param tripId - Trip containing the poll.
 * @returns A mutation accepting a poll identifier and validated draft.
 */
export const useUpdatePoll = (tripId: string) => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({
      pollId,
      input,
    }: {
      pollId: string;
      input: CreatePollInput;
    }) =>
      patchToApi<Poll, CreatePollInput>(
        `/trip/${tripId}/polls/${pollId}`,
        input,
      ),
    onSuccess: async (poll) => {
      client.setQueryData<Poll[]>(pollsQueryKey(tripId), (current) =>
        (current ?? []).map((item) => (item._id === poll._id ? poll : item)),
      );
      await client.invalidateQueries({ queryKey: pollsQueryKey(tripId) });
    },
    retry: 0,
  });
};

/**
 * Closes an active poll through the authenticated trip API.
 * @param tripId - Trip containing the poll.
 * @returns A mutation that replaces the closed poll in the cache.
 */
export const useClosePoll = (tripId: string) => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (pollId: string) =>
      patchToApi<Poll, Record<string, never>>(
        `/trip/${tripId}/polls/${pollId}/close`,
        {},
      ),
    onSuccess: async (poll) => {
      client.setQueryData<Poll[]>(pollsQueryKey(tripId), (current) =>
        (current ?? []).map((item) => (item._id === poll._id ? poll : item)),
      );
      await client.invalidateQueries({ queryKey: pollsQueryKey(tripId) });
    },
    retry: 0,
  });
};

/**
 * Submits or changes the authenticated member's ballot for one poll.
 * @param tripId - Trip containing the poll.
 * @returns A mutation that replaces the matching poll in the cache on success.
 */
export const useSubmitPollVote = (tripId: string, userId?: string) => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({
      pollId,
      optionIndex,
    }: {
      pollId: string;
      optionIndex: number;
    }) =>
      postToApi<SubmitPollVoteResponse, { optionIndex: number }>(
        `/trip/${tripId}/polls/${pollId}/vote`,
        { optionIndex },
      ),
    onMutate: async ({ pollId, optionIndex }) => {
      await client.cancelQueries({ queryKey: pollsQueryKey(tripId) });
      const previous = client.getQueryData<Poll[]>(pollsQueryKey(tripId));

      if (userId) {
        client.setQueryData<Poll[]>(pollsQueryKey(tripId), (current) =>
          (current ?? []).map((poll) => {
            if (poll._id !== pollId) return poll;
            const otherVotes = (poll.votes ?? []).filter(
              (vote) => String(vote.userId) !== String(userId),
            );
            return {
              ...poll,
              votes: [
                ...otherVotes,
                {
                  userId,
                  optionIndex,
                },
              ],
            };
          }),
        );
      }

      return { previous };
    },
    onError: (_error, _variables, context) => {
      if (context?.previous) {
        client.setQueryData(pollsQueryKey(tripId), context.previous);
      }
    },
    onSuccess: async (result) => {
      client.setQueryData<Poll[]>(pollsQueryKey(tripId), (current) =>
        (current ?? []).map((item) =>
          item._id === result.poll._id ? result.poll : item,
        ),
      );
      await client.invalidateQueries({ queryKey: pollsQueryKey(tripId) });
    },
    retry: 0,
  });
};
