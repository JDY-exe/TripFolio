import {
  type InfiniteData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import type { EventData } from './events';
import {
  getFromApi,
  isNotFoundApiError,
  patchToApi,
  postToApi,
} from '../utils/api';
import { createCheckedPatch, saveChecked } from '../utils/checkedSave';

export interface Itinerary {
  version: number;
  _id: string;
  title: string;
  description: string;
  startDate: string;
  endDate: string;
}

export interface ArchivedItineraryNote {
  version: number;
  _id: string;
  tripId: string;
  itineraryId: string;
  authorId: string;
  content: string;
  createdAt: string;
  updatedAt: string;
}

/** Creates an archived-note cache key isolated by user and trip. */
export const archivedItineraryNoteQueryKey = (
  userId?: string,
  tripId?: string,
) => ['archived-itinerary-note', userId, tripId] as const;

/**
 * Loads the current user's note for one archived trip.
 * @param userId - Authenticated user identifier; disables the query when absent.
 * @param tripId - Archived trip identifier; disables the query when absent.
 * @returns The private note and query status, or null when no note exists.
 */
export const useArchivedItineraryNote = (userId?: string, tripId?: string) => {
  const query = useQuery({
    queryKey: archivedItineraryNoteQueryKey(userId, tripId),
    queryFn: () =>
      getFromApi<ArchivedItineraryNote | null>(`/itinerary/${tripId}/notes`),
    enabled: Boolean(userId && tripId),
  });

  return {
    note: query.data,
    isPending: query.isPending,
    isError: query.isError,
    refetch: query.refetch,
  };
};

interface SaveArchivedItineraryNoteInput {
  content: string;
  noteId?: string;
  original?: ArchivedItineraryNote;
  onRebase?: (
    current: ArchivedItineraryNote,
    changes: Record<string, unknown>,
  ) => void;
}

/**
 * Creates or updates a private archived-itinerary note and synchronizes its cache.
 * @param userId - Authenticated user owning the note cache.
 * @param tripId - Archived trip containing the note.
 * @returns A mutation accepting note content and the existing note ID, if present.
 */
export const useSaveArchivedItineraryNote = (
  userId: string,
  tripId: string,
) => {
  const queryClient = useQueryClient();
  const queryKey = archivedItineraryNoteQueryKey(userId, tripId);

  return useMutation({
    mutationFn: ({
      content,
      noteId,
      original,
      onRebase,
    }: SaveArchivedItineraryNoteInput) =>
      noteId
        ? saveChecked<ArchivedItineraryNote>(
            `/itinerary/${tripId}/notes`,
            createCheckedPatch(original!, { content }),
            {},
            (current, changes) =>
              onRebase?.(current as unknown as ArchivedItineraryNote, changes),
          )
        : postToApi<ArchivedItineraryNote>(`/itinerary/${tripId}/notes`, {
            content,
          }),
    onSuccess: (note) => {
      queryClient.setQueryData(queryKey, note);
    },
  });
};

export interface PublicItineraryTraveler {
  id: string;
  username: string;
  profile_picture?: string | null;
}

export interface PublicItineraryOwner {
  id: string;
  username: string;
  profile_picture?: string | null;
}

export type FeedScope = 'all' | 'friends';
export type FeedSort = 'top' | 'recent';

export interface PublicItineraryFeedItem {
  tripId: string;
  tripName: string;
  location?: string;
  archived?: boolean;
  hasCover?: boolean;
  travelerCount?: number;
  eventCount?: number;
  tripStartDate: string;
  tripEndDate: string;
  isFriend: boolean;
  createdAt: string;
  owner: PublicItineraryOwner | null;
  itinerary: Itinerary;
  votes?: number;
  hasUpvoted?: boolean;
  hasDownvoted?: boolean;
}

export interface PublicItineraryFeedPage {
  items: PublicItineraryFeedItem[];
  nextPage: number | null;
}

export interface PublicItineraryDetails {
  trip: {
    _id: string;
    name: string;
    startDate: string;
    endDate: string;
    archived?: boolean;
  };
  owner: PublicItineraryOwner | null;
  travelers: PublicItineraryTraveler[];
  itinerary: Itinerary;
  events: EventData[];
}

export interface TripVoteResponse {
  trip: { votes: number };
  hasUpvoted: boolean;
  hasDownvoted: boolean;
}

/** Creates a root cache key for all public itinerary feed variants for a user.
 * @param userId - Authenticated account ID, if available.
 * @returns Prefix query key matching every feed filter/sort cache entry for the user.
 */
export const publicItineraryFeedRootKey = (userId?: string) =>
  ['public-itinerary-feed', userId] as const;

/** Creates a cache key for a user's filtered and sorted public itinerary feed.
 * @param userId - Authenticated account ID.
 * @param location - Optional trimmed location filter string.
 * @param scope - Whether to show all public trips or friends only.
 * @param sort - Deterministic ordering applied by the API.
 * @returns Scoped query key for infinite pagination.
 */
export const publicItineraryFeedQueryKey = (
  userId?: string,
  location = '',
  scope: FeedScope = 'all',
  sort: FeedSort = 'top',
) => ['public-itinerary-feed', userId, location, scope, sort] as const;

/** Loads public itineraries filtered by location, scope, and sort as the user scrolls.
 * @param userId - Authenticated account ID.
 * @param location - Optional location search filter.
 * @param scope - Feed audience filter (`all` or `friends`).
 * @param sort - Deterministic feed sort (`top` or `recent`).
 * @returns Infinite-query pages and controls for loading subsequent pages.
 */
export const usePublicItineraryFeed = (
  userId?: string,
  location = '',
  scope: FeedScope = 'all',
  sort: FeedSort = 'top',
) =>
  useInfiniteQuery({
    queryKey: publicItineraryFeedQueryKey(userId, location, scope, sort),
    queryFn: ({ pageParam }) =>
      getFromApi<PublicItineraryFeedPage>('/api/itineraries/feed', {
        params: {
          page: pageParam,
          limit: 10,
          ...(location.trim() ? { location: location.trim() } : {}),
          ...(scope !== 'all' ? { scope } : {}),
          ...(sort !== 'top' ? { sort } : {}),
        },
      }),
    initialPageParam: 0,
    getNextPageParam: (lastPage) => lastPage.nextPage ?? undefined,
    enabled: Boolean(userId),
  });

/** Computes the next local vote state for an optimistic toggle before server confirmation.
 * @param item - Current feed item before the vote action.
 * @param isUpvote - True when clicking upvote, false when clicking downvote.
 * @returns Updated votes count and directional flags matching server toggle rules.
 */
export const computeOptimisticVote = (
  item: Pick<PublicItineraryFeedItem, 'votes' | 'hasUpvoted' | 'hasDownvoted'>,
  isUpvote: boolean,
): { votes: number; hasUpvoted: boolean; hasDownvoted: boolean } => {
  const currentVotes = item.votes ?? 0;
  const wasUpvoted = Boolean(item.hasUpvoted);
  const wasDownvoted = Boolean(item.hasDownvoted);

  if (isUpvote) {
    if (wasUpvoted) {
      return {
        votes: currentVotes - 1,
        hasUpvoted: false,
        hasDownvoted: false,
      };
    }
    return {
      votes: currentVotes + (wasDownvoted ? 2 : 1),
      hasUpvoted: true,
      hasDownvoted: false,
    };
  }

  if (wasDownvoted) {
    return {
      votes: currentVotes + 1,
      hasUpvoted: false,
      hasDownvoted: false,
    };
  }

  return {
    votes: currentVotes - (wasUpvoted ? 2 : 1),
    hasUpvoted: false,
    hasDownvoted: true,
  };
};

/** Applies an item mapper across every page of an infinite public feed cache entry.
 * @param data - Cached infinite feed data, if present.
 * @param mapItem - Transform applied to each item; return null to remove the item.
 * @returns Updated infinite feed data, or the original value when absent.
 */
const mapInfiniteFeedItems = (
  data: InfiniteData<PublicItineraryFeedPage> | undefined,
  mapItem: (item: PublicItineraryFeedItem) => PublicItineraryFeedItem | null,
): InfiniteData<PublicItineraryFeedPage> | undefined => {
  if (!data) return data;
  return {
    ...data,
    pages: data.pages.map((page) => ({
      ...page,
      items: page.items
        .map(mapItem)
        .filter((entry): entry is PublicItineraryFeedItem => entry !== null),
    })),
  };
};

/** Toggles an upvote or downvote on a public itinerary with optimistic cache updates.
 * @param userId - Authenticated account ID owning the feed cache.
 * @returns A mutation accepting `tripId` and `isUpvote` and rolling back on error.
 */
export const useVotePublicItinerary = (userId?: string) => {
  const queryClient = useQueryClient();
  const rootKey = publicItineraryFeedRootKey(userId);

  return useMutation({
    mutationFn: ({ tripId, isUpvote }: { tripId: string; isUpvote: boolean }) =>
      patchToApi<TripVoteResponse, { tripId: string; isUpvote: boolean }>(
        '/trip/votes',
        { tripId, isUpvote },
      ),
    onMutate: async ({ tripId, isUpvote }) => {
      await queryClient.cancelQueries({ queryKey: rootKey });
      const previousFeeds = queryClient.getQueriesData<
        InfiniteData<PublicItineraryFeedPage>
      >({ queryKey: rootKey });

      queryClient.setQueriesData<InfiniteData<PublicItineraryFeedPage>>(
        { queryKey: rootKey },
        (existing) =>
          mapInfiniteFeedItems(existing, (item) =>
            item.tripId === tripId
              ? { ...item, ...computeOptimisticVote(item, isUpvote) }
              : item,
          ),
      );

      return { previousFeeds };
    },
    onError: (_error, _variables, context) => {
      if (!context?.previousFeeds) return;
      for (const [queryKey, snapshot] of context.previousFeeds) {
        queryClient.setQueryData(queryKey, snapshot);
      }
    },
    onSuccess: (result, { tripId }) => {
      queryClient.setQueriesData<InfiniteData<PublicItineraryFeedPage>>(
        { queryKey: rootKey },
        (existing) =>
          mapInfiniteFeedItems(existing, (item) =>
            item.tripId === tripId
              ? {
                  ...item,
                  votes: result.trip.votes,
                  hasUpvoted: result.hasUpvoted,
                  hasDownvoted: result.hasDownvoted,
                }
              : item,
          ),
      );
    },
  });
};

/** Marks a public trip private as an admin and removes it from cached feed pages.
 * @param userId - Authenticated admin account ID owning the feed cache.
 * @returns A mutation accepting the `tripId` to hide from the global feed.
 */
export const useHidePublicTrip = (userId?: string) => {
  const queryClient = useQueryClient();
  const rootKey = publicItineraryFeedRootKey(userId);

  return useMutation({
    mutationFn: (tripId: string) =>
      patchToApi<
        {
          message: string;
          trip: { _id: string; name: string; isPublic: boolean };
        },
        Record<string, never>
      >(`/admin/trips/${tripId}/make-private`, {}),
    onSuccess: (_result, tripId) => {
      queryClient.setQueriesData<InfiniteData<PublicItineraryFeedPage>>(
        { queryKey: rootKey },
        (existing) =>
          mapInfiniteFeedItems(existing, (item) =>
            item.tripId === tripId ? null : item,
          ),
      );
    },
  });
};

/** Checks whether the signed-in user has admin moderation privileges.
 * @param userId - Authenticated account ID; disables the query when absent.
 * @returns Boolean admin status backed by React Query.
 */
export const useAdminStatus = (userId?: string) => {
  const query = useQuery({
    queryKey: ['admin-status', userId],
    queryFn: () => getFromApi<{ isAdmin: boolean }>('/admin/status'),
    enabled: Boolean(userId),
    retry: false,
    staleTime: 5 * 60 * 1000,
  });

  return Boolean(query.data?.isAdmin);
};

/** Creates the cache key for a public itinerary detail view. */
export const publicItineraryQueryKey = (tripId?: string) =>
  ['public-itinerary', tripId] as const;

/** Loads a public itinerary and its events through the read-only API.
 * @param tripId - Public trip identifier; disables fetching when absent.
 * @returns Public trip, owner, itinerary, and event data with query state.
 */
export const usePublicItinerary = (tripId?: string) =>
  useQuery({
    queryKey: publicItineraryQueryKey(tripId),
    queryFn: () =>
      getFromApi<PublicItineraryDetails>(`/api/itineraries/${tripId}`),
    retry: (failureCount, error) =>
      !isNotFoundApiError(error) && failureCount < 3,
    enabled: Boolean(tripId),
  });

/** Creates the cache key for a trip's itinerary. */
export const itineraryQueryKey = (tripId?: string) =>
  ['itinerary', tripId] as const;

/** Loads a trip's itinerary and returns its data and query state by name.
 * @param tripId - Trip identifier; disables the query when absent.
 * @returns Itinerary data, loading and error state, and a retry function.
 */
export const useItinerary = (tripId?: string) => {
  const {
    data: itinerary,
    isPending,
    isError,
    refetch,
  } = useQuery({
    queryKey: itineraryQueryKey(tripId),
    queryFn: () => getFromApi<Itinerary>(`/itinerary?id=${tripId}`),
    enabled: Boolean(tripId),
  });

  return { itinerary, isPending, isError, refetch };
};
