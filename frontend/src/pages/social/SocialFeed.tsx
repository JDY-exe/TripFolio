import { useEffect, useRef, useState } from 'react';
import {
  Button,
  LoadingIndicator,
  Text,
  TextField,
} from '../../components/common';
import ErrorDisplay from '../../components/common/ErrorDisplay/ErrorDisplay';
import { useAuth } from '../../contexts/AuthContext';
import { usePublicItineraryFeed } from '../../queries/itineraries';
import ItineraryFeedCard from './ItineraryFeedCard';
import { getFromApi } from '../../utils/api';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Modal } from '../../components/common';
import { patchToApi, getApiErrorMessage } from '../../utils/api';
import { Search } from 'lucide-react';

/** Displays a paginated, vertically scrollable feed of public itineraries.
 * @returns The Social page with loading, retry, empty, and pagination states.
 */
const SocialFeed = () => {
  const { user } = useAuth();
  const sentinelRef = useRef<HTMLDivElement>(null);
  const [locationFilter, setLocationFilter] = useState('');
  const {
    data,
    isPending,
    isError,
    refetch,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = usePublicItineraryFeed(user?.id, locationFilter);
  const items = data?.pages.flatMap((page) => page.items) ?? [];
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [locationInput, setLocationInput] = useState('');
  const handleLocationSearch = () => {
    setLocationFilter(locationInput.trim());
  };
  const [isAdmin, setIsAdmin] = useState(false);
  useEffect(() => {
    let active = true;
    const checkAdminStatus = async () => {
      try {
        const result = await getFromApi<{ isAdmin: boolean }>('/admin/status');
        if (active) {
          setIsAdmin(result.isAdmin);
        }
      } catch (error) {
        console.error('Failed to check admin status:', error);
        if (active) setIsAdmin(false);
      }
    };
    if (user?.id) {
      void checkAdminStatus();
    } else {
      setIsAdmin(false);
    }
    return () => {
      active = false;
    };
  }, [user?.id]);

  const handleCloseSearch = () => {
    setIsSearchOpen(false);
    setLocationInput('');
    setLocationFilter('');
    void refetch(); // Reset the feed to show all public itineraries
  };

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || !hasNextPage || isFetchingNextPage) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) void fetchNextPage();
      },
      { rootMargin: '360px' },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [fetchNextPage, hasNextPage, isFetchingNextPage]);
  const SOCIAL_MASK = 1 << 6;

  const ONBOARDING_QUERY_KEY = (userId?: string) => [
    'onboarding-status',
    userId,
  ];

  const queryClient = useQueryClient();

  const [welcomeDismissed, setWelcomeDismissed] = useState(false);
  const [searchDismissed, setSearchDismissed] = useState(false);
  const [onboardingError, setOnboardingError] = useState<string | null>(null);

  const onboarding = useQuery({
    queryKey: ONBOARDING_QUERY_KEY(user?.id),
    queryFn: () =>
      getFromApi<{ status: number }>('/users/onboarding'),
    enabled: Boolean(user?.id),
  });

  const onboardingStatus = onboarding.data?.status;

  const socialCompleted =
    onboardingStatus !== undefined &&
    (onboardingStatus & SOCIAL_MASK) === SOCIAL_MASK;

  const onboardingStage =
    !user?.id ||
      onboarding.isPending ||
      onboarding.isError ||
      onboardingStatus === undefined ||
      socialCompleted
      ? null
      : !welcomeDismissed
        ? 'welcome'
        : !searchDismissed
          ? 'search'
          : 'card';

  const completeOnboarding = useMutation({
    mutationFn: () =>
      patchToApi<{ status: number }, { mask: number }>(
        '/users/onboarding',
        { mask: SOCIAL_MASK },
      ),
    onSuccess: (result) => {
      queryClient.setQueryData(
        ONBOARDING_QUERY_KEY(user?.id),
        result,
      );
      setOnboardingError(null);
    },
    onError: (error) => {
      setOnboardingError(
        getApiErrorMessage(
          error,
          'Failed to save onboarding progress. Please try again.',
        ),
      );
    },
  });


  return (
    <section aria-labelledby="social-heading" className="mx-auto max-w-2xl">

      {onboardingStage === 'welcome' && (
        <Modal
          open
          title="Welcome to the Social Feed!"
          description="Discover adventures shared by other travelers."
          onClose={() => setWelcomeDismissed(true)}
          footer={(requestClose) => (
            <Button onClick={requestClose}>
              Let's explore
            </Button>
          )}
        >
          <div className="space-y-3">
            <Text>
              The Global Feed lets you explore public itineraries
              created and shared by other TripFolio users.
            </Text>

            <Text>
              You can discover destinations, get inspiration for
              your own trips, and see how other travelers organize
              their adventures.
            </Text>

            <Text>
              You can also interact with other travelers by voting
              on their itineraries.
            </Text>
          </div>
        </Modal>
      )}

      {(onboardingStage === 'search' || onboardingStage === 'card') && (
        <div
          className="fixed inset-0 z-[40] bg-black/60"
          aria-hidden="true"
        />
      )}

      <header className="mb-7 flex items-center justify-between gap-4">
        <Text as="h1" id="social-heading" variant="display">
          Global feed
        </Text>

        <div className="flex items-center gap-2">
          {isSearchOpen && (
            <form
              className="flex items-center gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                handleLocationSearch();
              }}
            >
              <div className="w-44 sm:w-56">
                <TextField
                  id="social-location-search"
                  label="Search by location"
                  type="text"
                  placeholder="City or country..."
                  value={locationInput}
                  onChange={(event) => setLocationInput(event.target.value)}
                />
              </div>

              <Button type="submit" size="sm">
                Search
              </Button>
            </form>
          )}


          <div
            className={
              onboardingStage === 'search'
                ? 'relative z-[50]'
                : 'relative'
            }
          >
            <button
              type="button"
              onClick={() => setIsSearchOpen((open) => !open)}
              aria-label={
                isSearchOpen ? 'Close location search' : 'Search by location'
              }
              className="flex h-10 w-10 shrink-0 items-center justify-center
      rounded-full hover:bg-surface-container"
            >
              <Search size={20} aria-hidden="true" />
            </button>

            {onboardingStage === 'search' && (
              <div
                className="absolute right-0 top-full z-[60] mt-3
        w-72 rounded-xl border border-outline-variant
        bg-surface p-5 text-on-surface shadow-xl"
                role="dialog"
                aria-labelledby="social-search-onboarding-title"
              >
                <Text
                  as="h2"
                  id="social-search-onboarding-title"
                  variant="title"
                >
                  Find trips by location
                </Text>

                <Text className="mt-2">
                  Looking for inspiration in a particular area?
                  Use this search button to find public itineraries
                  by city, country, or other location.
                </Text>

                <div className="mt-4 flex justify-end">
                  <Button onClick={() => setSearchDismissed(true)}>
                    Got it!
                  </Button>
                </div>
              </div>
            )}
          </div>

        </div>
      </header>

      {locationFilter && (
        <div className="mb-5 flex items-center gap-2">
          <Text color="muted" variant="caption">
            Location: {locationFilter}
          </Text>
          <button
            type="button"
            onClick={handleCloseSearch}
            className="text-sm underline"
          >
            Clear filter
          </button>
        </div>
      )}

      {isPending && (
        <div
          className="flex min-h-48 items-center justify-center"
          role="status"
        >
          <LoadingIndicator size={56} label="Loading public itineraries" />
        </div>
      )}
      {!isPending && isError && (
        <div className="flex flex-col items-center gap-4 rounded-panel bg-surface-container-low p-8 text-center">
          <ErrorDisplay message="Could not load public itineraries." />
          <Button size="sm" onClick={() => void refetch()}>
            Retry
          </Button>
        </div>
      )}
      {!isPending && !isError && items.length === 0 && (
        <div className="rounded-panel bg-surface-container-low px-6 py-12 text-center">
          <Text as="h2" variant="title">
            {locationFilter
              ? 'No itineraries found for this location'
              : 'No public itineraries yet'}
          </Text>
          <Text color="muted" className="mt-2">
            Public trips will show up here when they are shared.
          </Text>
          {onboardingStage === 'card' && (
            <div className="mt-5 rounded-xl border border-outline-variant bg-surface p-5 text-left">
              <Text as="h2" variant="title">
                Explore public itineraries
              </Text>

              <Text className="mt-2">
                When public trips are available, you'll see them here.
                You can upvote, downvote, or open any trip to explore
                its detailed itinerary.
              </Text>

              {onboardingError && (
                <Text color="error" className="mt-3" role="alert">
                  {onboardingError}
                </Text>
              )}

              <div className="mt-4 flex justify-end">
                <Button
                  disabled={completeOnboarding.isPending}
                  onClick={() => completeOnboarding.mutate()}
                >
                  {completeOnboarding.isPending ? 'Saving...' : 'Got it!'}
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
      {!isPending && !isError && items.length > 0 && (
        <div className="flex flex-col gap-6">
          {items.map((item, index) => (
            <div
              key={item.tripId}
              className={
                onboardingStage === 'card' && index === 0
                  ? 'relative z-[50]'
                  : 'relative'
              }
            >
              <ItineraryFeedCard item={item} isAdmin={isAdmin} />

              {onboardingStage === 'card' && index === 0 && (
                <div
                  className="fixed left-1/2 top-24 z-[60] w-[calc(100%-2rem)]
  max-w-2xl -translate-x-1/2 rounded-xl
  border border-outline-variant bg-surface
  p-5 text-on-surface shadow-xl"
                  role="dialog"
                  aria-labelledby="social-card-onboarding-title"
                >
                  <Text
                    as="h2"
                    id="social-card-onboarding-title"
                    variant="title"
                  >
                    Explore other travelers' trips
                  </Text>

                  <Text className="mt-2">
                    Each card represents a public trip shared by another traveler.
                  </Text>

                  <Text className="mt-2">
                    You can upvote or downvote an itinerary to share your opinion.
                    You can also click the card to see a detailed view of their
                    itinerary, including their planned events and activities.
                  </Text>

                  {onboardingError && (
                    <Text color="error" className="mt-3" role="alert">
                      {onboardingError}
                    </Text>
                  )}

                  <div className="mt-4 flex justify-end">
                    <Button
                      disabled={completeOnboarding.isPending}
                      onClick={() => completeOnboarding.mutate()}
                    >
                      {completeOnboarding.isPending
                        ? 'Saving...'
                        : onboardingError
                          ? 'Try again'
                          : 'Got it!'}
                    </Button>
                  </div>
                </div>
              )}
            </div>
          ))}
          <div
            ref={sentinelRef}
            className="flex min-h-16 items-center justify-center"
            role={isFetchingNextPage ? 'status' : undefined}
          >
            {isFetchingNextPage && (
              <LoadingIndicator size={40} label="Loading more itineraries" />
            )}
          </div>
          {!hasNextPage && (
            <Text color="muted" variant="caption" className="pb-4 text-center">
              You are all caught up.
            </Text>
          )}
        </div>
      )}
    </section>
  );
};

export default SocialFeed;
