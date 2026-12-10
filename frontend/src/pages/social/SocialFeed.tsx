import { ArrowUp, RefreshCw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  Button,
  displayAlert,
  IconButton,
  Modal,
  Text,
} from '../../components/common';
import ErrorDisplay from '../../components/common/ErrorDisplay/ErrorDisplay';
import { useAuth } from '../../contexts/AuthContext';
import {
  type FeedScope,
  type FeedSort,
  type PublicItineraryFeedItem,
  useAdminStatus,
  useHidePublicTrip,
  usePublicItineraryFeed,
  useVotePublicItinerary,
} from '../../queries/itineraries';
import { getApiErrorMessage } from '../../utils/api';
import FeedCardSkeleton from './FeedCardSkeleton';
import FeedEmptyState from './FeedEmptyState';
import FeedToolbar from './FeedToolbar';
import ItineraryFeedCard from './ItineraryFeedCard';
import {
  CardOnboardingCallout,
  SearchOnboardingPopover,
  SocialFeedOnboardingBackdrop,
  SocialFeedWelcomeModal,
} from './SocialFeedOnboarding';
import { useSocialOnboarding } from './useSocialOnboarding';

const BACK_TO_TOP_SCROLL_THRESHOLD = 600;

/**
 * Displays a paginated, vertically scrollable social feed of public itineraries
 * with sticky location search, deterministic audience and sort controls,
 * optimistic voting, skeleton loading, and admin moderation.
 *
 * @returns The Global Feed page with loading, error, empty, and pagination states.
 */
const SocialFeed = () => {
  const { user } = useAuth();
  const sentinelRef = useRef<HTMLDivElement>(null);

  const [locationInput, setLocationInput] = useState('');
  const [locationFilter, setLocationFilter] = useState('');
  const [scope, setScope] = useState<FeedScope>('all');
  const [sort, setSort] = useState<FeedSort>('top');
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [pendingVoteTripId, setPendingVoteTripId] = useState<string | null>(
    null,
  );
  const [tripToHide, setTripToHide] = useState<PublicItineraryFeedItem | null>(
    null,
  );

  const isAdmin = useAdminStatus(user?.id);
  const onboarding = useSocialOnboarding(user?.id);
  const voteMutation = useVotePublicItinerary(user?.id);
  const hideMutation = useHidePublicTrip(user?.id);

  const {
    data,
    isPending,
    isError,
    isRefetching,
    refetch,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isFetchNextPageError,
  } = usePublicItineraryFeed(user?.id, locationFilter, scope, sort);

  const items = data?.pages.flatMap((page) => page.items) ?? [];

  /** Applies the current search draft to the active location filter. */
  const handleLocationSubmit = () => {
    setLocationFilter(locationInput.trim());
  };

  /** Clears both the location draft and active query filter. */
  const handleClearLocation = () => {
    setLocationInput('');
    setLocationFilter('');
  };

  /** Scrolls smoothly back to the top of the feed, respecting reduced-motion settings. */
  const handleScrollToTop = () => {
    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches;
    window.scrollTo({
      top: 0,
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
    });
  };

  /** Submits an optimistic upvote or downvote and alerts on server failure.
   * @param tripId - Public trip identifier to vote on.
   * @param isUpvote - True for upvote, false for downvote.
   */
  const handleVote = (tripId: string, isUpvote: boolean) => {
    if (pendingVoteTripId === tripId) return;
    setPendingVoteTripId(tripId);
    voteMutation.mutate(
      { tripId, isUpvote },
      {
        onError: (error) => {
          displayAlert({
            title: 'Vote not saved',
            message: getApiErrorMessage(
              error,
              'Could not update your vote. Please try again.',
            ),
            tone: 'error',
          });
        },
        onSettled: () => {
          setPendingVoteTripId((current) =>
            current === tripId ? null : current,
          );
        },
      },
    );
  };

  /** Confirms admin hiding of a public trip and reports outcome via toast. */
  const handleConfirmHide = () => {
    if (!tripToHide || hideMutation.isPending) return;
    const target = tripToHide;
    hideMutation.mutate(target.tripId, {
      onSuccess: () => {
        setTripToHide(null);
        displayAlert({
          message: `"${target.tripName}" was hidden from the Global Feed.`,
          tone: 'success',
        });
      },
      onError: (error) => {
        displayAlert({
          title: 'Could not hide trip',
          message: getApiErrorMessage(
            error,
            'Failed to hide this public trip. Please try again.',
          ),
          tone: 'error',
        });
      },
    });
  };

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || !hasNextPage || isFetchingNextPage || isFetchNextPageError)
      return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) void fetchNextPage();
      },
      { rootMargin: '360px' },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [fetchNextPage, hasNextPage, isFetchingNextPage, isFetchNextPageError]);

  useEffect(() => {
    const handleScroll = () => {
      setShowBackToTop(window.scrollY > BACK_TO_TOP_SCROLL_THRESHOLD);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const isRefreshing = isRefetching && !isFetchingNextPage;

  return (
    <>
      <section
        aria-labelledby="social-heading"
        className="mx-auto max-w-[600px]"
      >
        <SocialFeedOnboardingBackdrop stage={onboarding.stage} />

        <header className="mb-2 flex items-center justify-between gap-4">
          <Text as="h1" id="social-heading" variant="display">
            Global feed
          </Text>

          <IconButton
            variant="ghost"
            label="Refresh feed"
            data-cy="feed-refresh"
            disabled={isPending || isRefreshing}
            onClick={() => void refetch()}
            icon={
              <RefreshCw
                aria-hidden
                size={20}
                className={isRefreshing ? 'motion-safe:animate-spin' : ''}
              />
            }
          />
        </header>

        <FeedToolbar
          locationInput={locationInput}
          locationFilter={locationFilter}
          scope={scope}
          sort={sort}
          highlightSearch={onboarding.stage === 'search'}
          searchOnboardingPopover={
            onboarding.stage === 'search' && (
              <SearchOnboardingPopover onDismiss={onboarding.dismissSearch} />
            )
          }
          onLocationInputChange={setLocationInput}
          onLocationSubmit={handleLocationSubmit}
          onClearLocation={handleClearLocation}
          onScopeChange={setScope}
          onSortChange={setSort}
        />

        {isPending && (
          <div
            role="status"
            aria-label="Loading public itineraries"
            className="flex flex-col gap-6"
          >
            <FeedCardSkeleton />
            <FeedCardSkeleton />
            <FeedCardSkeleton />
          </div>
        )}

        {!isPending && isError && items.length === 0 && (
          <div
            data-cy="feed-error-state"
            className="flex flex-col items-center gap-4 rounded-panel border border-outline-variant/60 bg-surface-container-low p-8 text-center"
          >
            <ErrorDisplay message="Could not load public itineraries." />
            <Button size="sm" onClick={() => void refetch()}>
              Retry
            </Button>
          </div>
        )}

        {!isPending && !isError && items.length === 0 && (
          <FeedEmptyState
            onboardingContent={
              onboarding.stage === 'card' && (
                <CardOnboardingCallout
                  isEmptyFeed
                  error={onboarding.onboardingError}
                  isCompleting={onboarding.isCompleting}
                  onComplete={onboarding.complete}
                />
              )
            }
          />
        )}

        {!isPending && items.length > 0 && (
          <div data-cy="feed-list" className="flex flex-col gap-6">
            {items.map((item, index) => (
              <div
                key={item.tripId}
                className={
                  onboarding.stage === 'card' && index === 0
                    ? 'relative z-[50]'
                    : 'relative'
                }
              >
                <ItineraryFeedCard
                  item={item}
                  isAdmin={isAdmin}
                  isVoting={pendingVoteTripId === item.tripId}
                  onVote={handleVote}
                  onRequestHide={setTripToHide}
                />
              </div>
            ))}

            {isFetchingNextPage && (
              <div role="status" aria-label="Loading more itineraries">
                <FeedCardSkeleton />
              </div>
            )}

            {isFetchNextPageError && (
              <div
                data-cy="feed-pagination-error"
                className="flex flex-col items-center gap-3 rounded-panel border border-outline-variant/60 bg-surface-container-low p-5 text-center"
              >
                <Text color="muted">Could not load more itineraries.</Text>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => void fetchNextPage()}
                >
                  Try again
                </Button>
              </div>
            )}

            <div ref={sentinelRef} className="h-2" aria-hidden="true" />

            {!hasNextPage && !isFetchNextPageError && (
              <div
                data-cy="feed-end-state"
                className="flex flex-col items-center gap-2 border-t border-outline-variant/50 pt-6 pb-4 text-center"
              >
                <Text color="muted" variant="caption">
                  You&apos;re all caught up.
                </Text>
                <Button
                  variant="ghost"
                  size="sm"
                  leadingIcon={<ArrowUp aria-hidden size={15} />}
                  onClick={handleScrollToTop}
                >
                  Back to top
                </Button>
              </div>
            )}
          </div>
        )}
      </section>

      {showBackToTop && (
        <div className="fixed right-4 bottom-24 z-15 sm:right-8">
          <Button
            variant="secondary"
            size="sm"
            data-cy="feed-back-to-top"
            leadingIcon={<ArrowUp aria-hidden size={16} />}
            onClick={handleScrollToTop}
            className="shadow-raised"
          >
            Top
          </Button>
        </div>
      )}

      <SocialFeedWelcomeModal
        open={onboarding.stage === 'welcome'}
        onDismiss={onboarding.dismissWelcome}
      />

      {onboarding.stage === 'card' && items.length > 0 && (
        <CardOnboardingCallout
          isEmptyFeed={false}
          error={onboarding.onboardingError}
          isCompleting={onboarding.isCompleting}
          onComplete={onboarding.complete}
        />
      )}

      <Modal
        data-cy="hide-public-trip-dialog"
        open={Boolean(tripToHide)}
        title="Hide trip from Global Feed?"
        description="This sets the trip to private so it no longer appears in the public feed."
        dismissDisabled={hideMutation.isPending}
        onClose={() => setTripToHide(null)}
        footer={(requestClose) => (
          <>
            <Button
              variant="ghost"
              disabled={hideMutation.isPending}
              onClick={requestClose}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              data-cy="confirm-hide-public-trip"
              disabled={hideMutation.isPending}
              onClick={handleConfirmHide}
            >
              {hideMutation.isPending ? 'Hiding...' : 'Hide trip'}
            </Button>
          </>
        )}
      >
        {tripToHide && (
          <Text>
            Are you sure you want to make{' '}
            <strong className="font-semibold">{tripToHide.tripName}</strong>{' '}
            private? The trip owner can still access it from My Trips.
          </Text>
        )}
      </Modal>
    </>
  );
};

export default SocialFeed;
