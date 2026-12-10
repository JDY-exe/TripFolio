import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { deleteFromApi, getFromApi, patchToApi, postToApi } from '../utils/api';
import {
  PLACE_PHOTO_GC_TIME_MS,
  PLACE_PHOTO_STALE_TIME_MS,
  type EventPhotoData,
} from './events';
import { eventsQueryKey } from './events';

export interface PollProposal {
  _id: string;
  title: string;
  address: string;
  placeId?: string | null;
  eventType: 'activity' | 'restaurant';
  notes: string;
  referenceUrl: string;
}
export type PollDeadlinePreset =
  '24hr' | '3days' | 'week' | 'tripStart' | 'custom';
export interface CreatePollInput {
  deadlinePreset?: PollDeadlinePreset;
  question: string;
  startTime: string;
  endTime: string;
  expiresAt: string;
  options: Omit<PollProposal, '_id'>[];
}
export interface Poll extends Omit<CreatePollInput, 'options'> {
  _id: string;
  tripId: string;
  createdBy: string;
  options: PollProposal[];
  votingStartedAt?: string | null;
  status: 'active' | 'closed' | 'cancelled';
  closedAt?: string;
  winningOptionId?: string;
  eventId?: string;
  createdAt: string;
  votes: { userId: string; optionId: string }[];
}

/** Builds the cache key for one trip's member-only polls. @param tripId Trip identifier. @returns A query key. */
export const pollsQueryKey = (tripId: string) => ['polls', tripId] as const;

/** Loads polls while visible, refreshing events when a deadline resolves. @param tripId Trip identifier. @param itineraryId Event collection identifier. @returns Poll query state. */
export const usePolls = (tripId?: string, itineraryId?: string) => {
  const client = useQueryClient();
  return useQuery({
    queryKey: pollsQueryKey(tripId ?? ''),
    queryFn: async () => {
      const polls = await getFromApi<Poll[]>(`/trip/${tripId}/polls`);
      if (!Array.isArray(polls)) throw new Error('Expected an array of polls.');
      const previous = client.getQueryData<Poll[]>(pollsQueryKey(tripId ?? ''));
      if (
        polls.some(
          (poll) =>
            poll.eventId &&
            !previous?.some(
              (item) => item._id === poll._id && item.eventId === poll.eventId,
            ),
        )
      ) {
        await client.invalidateQueries({
          queryKey: itineraryId ? eventsQueryKey(itineraryId) : ['events'],
        });
      }
      return polls;
    },
    enabled: Boolean(tripId),
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
  });
};

/** Creates shared mutation feedback for polls and their generated events. @param tripId Trip identifier. @returns Cache synchronization callback. */
const usePollSync = (tripId: string) => {
  const client = useQueryClient();
  return async (poll: Poll) => {
    client.setQueryData<Poll[]>(pollsQueryKey(tripId), (current) => [
      poll,
      ...(current ?? []).filter((item) => item._id !== poll._id),
    ]);
    await Promise.all([
      client.invalidateQueries({ queryKey: pollsQueryKey(tripId) }),
      client.invalidateQueries({ queryKey: ['events'] }),
    ]);
  };
};

/** Publishes a validated event poll. @param tripId Trip identifier. @returns Create mutation. */
export const useCreatePoll = (tripId: string) => {
  const onSuccess = usePollSync(tripId);
  return useMutation({
    mutationFn: (input: CreatePollInput) =>
      postToApi<Poll, CreatePollInput>(`/trip/${tripId}/polls`, input),
    onSuccess,
    retry: 0,
  });
};
/** Saves a poll before its first ballot. @param tripId Trip identifier. @returns Update mutation. */
export const useUpdatePoll = (tripId: string) => {
  const onSuccess = usePollSync(tripId);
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
    onSuccess,
    retry: 0,
  });
};
/** Ends voting and creates the winning event. @param tripId Trip identifier. @returns Close mutation. */
export const useClosePoll = (tripId: string) => {
  const onSuccess = usePollSync(tripId);
  return useMutation({
    mutationFn: (pollId: string) =>
      patchToApi<Poll, object>(`/trip/${tripId}/polls/${pollId}/close`, {}),
    onSuccess,
    retry: 0,
  });
};
/** Cancels a poll without creating an event. @param tripId Trip identifier. @returns Cancellation mutation. */
export const useCancelPoll = (tripId: string) => {
  const onSuccess = usePollSync(tripId);
  return useMutation({
    mutationFn: (pollId: string) =>
      patchToApi<Poll, object>(`/trip/${tripId}/polls/${pollId}/cancel`, {}),
    onSuccess,
    retry: 0,
  });
};
/** Submits or changes the member's single choice. @param tripId Trip identifier. @returns Vote mutation. */
export const useSubmitPollVote = (tripId: string) => {
  const onSuccess = usePollSync(tripId);
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ pollId, optionId }: { pollId: string; optionId: string }) =>
      postToApi<Poll, { optionId: string }>(
        `/trip/${tripId}/polls/${pollId}/vote`,
        { optionId },
      ),
    onSuccess,
    onError: () => {
      void client.invalidateQueries({ queryKey: pollsQueryKey(tripId) });
    },
    retry: 0,
  });
};

/** Removes a member's ballot immediately, rolling back only that poll if saving fails. @param tripId Trip identifier. @param userId Current member. @returns An optimistic removal mutation. */
export const useRemovePollVote = (tripId: string, userId?: string) => {
  const client = useQueryClient();
  const onSuccess = usePollSync(tripId);
  return useMutation({
    mutationFn: (pollId: string) =>
      deleteFromApi<Poll>(`/trip/${tripId}/polls/${pollId}/vote`),
    onMutate: async (pollId) => {
      await client.cancelQueries({ queryKey: pollsQueryKey(tripId) });
      const previous = client
        .getQueryData<Poll[]>(pollsQueryKey(tripId))
        ?.find((poll) => poll._id === pollId);
      client.setQueryData<Poll[]>(pollsQueryKey(tripId), (current) =>
        current?.map((poll) =>
          poll._id === pollId
            ? {
                ...poll,
                votes: poll.votes.filter((vote) => vote.userId !== userId),
              }
            : poll,
        ),
      );
      return { previous };
    },
    onError: (_error, pollId, context) => {
      if (context?.previous)
        client.setQueryData<Poll[]>(pollsQueryKey(tripId), (current) =>
          current?.map((poll) =>
            poll._id === pollId ? context.previous! : poll,
          ),
        );
      void client.invalidateQueries({ queryKey: pollsQueryKey(tripId) });
    },
    onSuccess,
    retry: 0,
  });
};

/** Loads a proposal's selected-place photo only when its card approaches the viewport,
 * reusing the result in memory across the active session.
 * @param tripId Trip identifier.
 * @param pollId Poll identifier.
 * @param optionId Proposal identifier.
 * @param placeId Matched place, if present.
 * @param enabled Whether the card is visible.
 * @returns Short-lived photo query state.
 */
export const usePollOptionPhoto = (
  tripId: string,
  pollId: string,
  optionId: string,
  placeId: string | null | undefined,
  enabled: boolean,
) =>
  useQuery({
    queryKey: ['place-photo', placeId ?? `${pollId}:${optionId}`],
    queryFn: () =>
      getFromApi<{ photo: EventPhotoData | null }>(
        `/trip/${tripId}/polls/${pollId}/options/${optionId}/photo`,
      ),
    enabled: Boolean(placeId) && enabled,
    retry: false,
    staleTime: PLACE_PHOTO_STALE_TIME_MS,
    gcTime: PLACE_PHOTO_GC_TIME_MS,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
