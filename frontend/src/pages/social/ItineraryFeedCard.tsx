import {
  ArrowBigDown,
  ArrowBigUp,
  ArrowRight,
  CalendarDays,
  Compass,
  Ellipsis,
  ExternalLink,
  Link2,
  MapPin,
  Share2,
  ShieldOff,
  UsersRound,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import {
  Avatar,
  Button,
  displayAlert,
  DropdownMenu,
  Text,
  type DropdownMenuItem,
} from '../../components/common';
import type { PublicItineraryFeedItem } from '../../queries/itineraries';
import TripPlaceholderArt from '../my-trips/TripPlaceholderArt';
import { useProtectedImage } from '../my-trips/useProtectedImage';
import {
  formatFullDate,
  formatRelativeTime,
  formatTripDateRange,
  formatTripDuration,
  getDistinctItinerarySubtitle,
} from './feedFormatting';

interface ItineraryFeedCardProps {
  item: PublicItineraryFeedItem;
  isAdmin: boolean;
  isVoting: boolean;
  onVote: (tripId: string, isUpvote: boolean) => void;
  onRequestHide?: (item: PublicItineraryFeedItem) => void;
}

/**
 * Renders one public itinerary as a 4-zone social feed card: author header with
 * overflow actions, cover media with destination pill, editorial story and trip
 * telemetry, and a dedicated engagement action bar.
 *
 * @param props - Feed item record, admin flag, and vote/moderation handlers.
 * @returns An accessible social feed article card.
 */
const ItineraryFeedCard = ({
  item,
  isAdmin,
  isVoting,
  onVote,
  onRequestHide,
}: ItineraryFeedCardProps) => {
  const navigate = useNavigate();
  const [isCopyingLink, setIsCopyingLink] = useState(false);

  const ownerName = item.owner?.username ?? 'Traveler';
  const detailPath = `/public-itinerary/${item.tripId}`;
  const coverPath =
    item.hasCover === false
      ? undefined
      : `/api/itineraries/${item.tripId}/cover`;
  const coverUrl = useProtectedImage(coverPath);

  const relativeTime = formatRelativeTime(item.createdAt);
  const fullSharedDate = formatFullDate(item.createdAt);
  const dateRange = formatTripDateRange(item.tripStartDate, item.tripEndDate);
  const duration = formatTripDuration(item.tripStartDate, item.tripEndDate);
  const subtitle = getDistinctItinerarySubtitle(
    item.tripName,
    item.itinerary.title,
  );
  const description = item.itinerary.description?.trim() ?? '';
  const location = item.location?.trim() ?? '';
  const votes = item.votes ?? 0;
  const hasUpvoted = Boolean(item.hasUpvoted);
  const hasDownvoted = Boolean(item.hasDownvoted);
  const showEventCount =
    typeof item.eventCount === 'number' && item.eventCount > 0;
  const showTravelerCount =
    typeof item.travelerCount === 'number' && item.travelerCount > 0;

  /** Copies the absolute public itinerary link and reports the result via toast.
   * @returns A promise that resolves once clipboard feedback is displayed.
   */
  const handleCopyLink = async () => {
    if (isCopyingLink) return;
    setIsCopyingLink(true);
    try {
      const shareUrl = `${window.location.origin}${detailPath}`;
      await navigator.clipboard.writeText(shareUrl);
      displayAlert({ message: 'Trip link copied.', tone: 'success' });
    } catch {
      displayAlert({
        message: 'Could not copy the trip link. Please try again.',
        tone: 'error',
      });
    } finally {
      setIsCopyingLink(false);
    }
  };

  const menuItems: DropdownMenuItem[] = [
    {
      label: 'Open itinerary',
      dataCy: `feed-menu-open-${item.tripId}`,
      icon: <ExternalLink aria-hidden size={16} />,
      onSelect: () => navigate(detailPath),
    },
    {
      label: 'Copy trip link',
      dataCy: `feed-menu-copy-${item.tripId}`,
      icon: <Link2 aria-hidden size={16} />,
      onSelect: () => {
        void handleCopyLink();
      },
    },
  ];

  if (isAdmin && onRequestHide) {
    menuItems.push({
      label: 'Hide from feed',
      dataCy: `feed-menu-hide-${item.tripId}`,
      tone: 'danger',
      icon: <ShieldOff aria-hidden size={16} />,
      onSelect: () => onRequestHide(item),
    });
  }

  return (
    <article
      data-cy={`feed-card-${item.tripId}`}
      className="overflow-hidden rounded-panel border border-outline-variant/70 bg-surface-container-low text-on-surface shadow-xs"
    >
      {/* Zone 1: Author header and overflow actions */}
      <div className="flex items-center gap-3 px-4 py-3.5 sm:px-5">
        <Avatar
          imageUrl={item.owner?.profile_picture}
          size="md"
          tone={item.isFriend ? 'secondary' : 'default'}
        />

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <Text
              as="p"
              variant="label"
              data-cy="feed-card-author"
              className="truncate font-semibold"
            >
              {ownerName}
            </Text>
            {item.isFriend && (
              <span
                data-cy="feed-card-friend-badge"
                className="inline-flex shrink-0 items-center gap-1 rounded-full bg-primary-container px-2 py-0.5 text-xs font-medium text-on-primary-container"
              >
                <UsersRound aria-hidden size={12} />
                Friend
              </span>
            )}
          </div>
          {relativeTime && (
            <Text as="p" variant="caption" color="muted">
              <time dateTime={item.createdAt} title={fullSharedDate}>
                {relativeTime}
              </time>
            </Text>
          )}
        </div>

        <DropdownMenu
          label={`More actions for ${item.tripName}`}
          data-cy={`feed-card-menu-${item.tripId}`}
          icon={<Ellipsis aria-hidden size={20} />}
          items={menuItems}
        />
      </div>

      {/* Zone 2: Cover photo or themed placeholder with destination context */}
      <Link
        to={detailPath}
        aria-label={`View ${item.tripName} itinerary`}
        data-cy={`feed-card-media-${item.tripId}`}
        className="group relative block aspect-video w-full overflow-hidden bg-surface-container focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
      >
        {coverUrl && (
          <img
            src={coverUrl}
            alt=""
            width={1200}
            height={675}
            loading="lazy"
            className="size-full object-cover motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-standard motion-safe:group-hover:scale-[1.02]"
          />
        )}
        {!coverUrl && <TripPlaceholderArt />}

        {coverUrl && location.length > 0 && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/50 via-black/15 to-transparent"
          />
        )}

        {location.length > 0 && (
          <span
            data-cy="feed-card-location"
            className="absolute bottom-3 left-3 inline-flex max-w-[75%] items-center gap-1.5 rounded-full bg-surface/92 px-3 py-1 text-xs font-medium text-on-surface shadow-xs backdrop-blur-xs sm:bottom-4 sm:left-4"
          >
            <MapPin aria-hidden size={14} className="shrink-0 text-primary" />
            <span className="truncate">{location}</span>
          </span>
        )}

        {item.archived && (
          <span
            data-cy="feed-card-archived"
            className="absolute top-3 right-3 rounded-full bg-surface/92 px-3 py-1 text-xs font-medium text-on-surface shadow-xs backdrop-blur-xs sm:top-4 sm:right-4"
          >
            Completed
          </span>
        )}
      </Link>

      {/* Zone 3: Story headline, clamped summary, and trip telemetry */}
      <div className="px-4 pt-4 pb-3.5 sm:px-5">
        <Link
          to={detailPath}
          data-cy={`feed-card-title-link-${item.tripId}`}
          className="group block rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <Text
            as="h2"
            variant="headline"
            data-cy="feed-card-title"
            className="text-balance wrap-break-word transition-colors group-hover:text-primary"
          >
            {item.tripName}
          </Text>

          {subtitle && (
            <Text
              as="p"
              variant="label"
              color="primary"
              data-cy="feed-card-subtitle"
              className="mt-1 truncate"
            >
              {subtitle}
            </Text>
          )}

          {description.length > 0 && (
            <Text
              as="p"
              color="muted"
              data-cy="feed-card-description"
              className="mt-2 line-clamp-3 whitespace-pre-wrap wrap-break-word"
            >
              {description}
            </Text>
          )}
        </Link>

        <div
          data-cy="feed-card-meta"
          className="mt-3.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-on-surface-variant"
        >
          {dateRange && (
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays
                aria-hidden
                size={15}
                className="shrink-0 text-primary"
              />
              <span>
                {dateRange}
                {duration ? ` · ${duration}` : ''}
              </span>
            </span>
          )}

          {showEventCount && (
            <span
              data-cy="feed-card-event-count"
              className="inline-flex items-center gap-1.5"
            >
              <Compass
                aria-hidden
                size={15}
                className="shrink-0 text-primary"
              />
              <span>
                {item.eventCount} {item.eventCount === 1 ? 'stop' : 'stops'}
              </span>
            </span>
          )}

          {showTravelerCount && (
            <span
              data-cy="feed-card-traveler-count"
              className="inline-flex items-center gap-1.5"
            >
              <UsersRound
                aria-hidden
                size={15}
                className="shrink-0 text-primary"
              />
              <span>
                {item.travelerCount}{' '}
                {item.travelerCount === 1 ? 'traveler' : 'travelers'}
              </span>
            </span>
          )}
        </div>
      </div>

      {/* Zone 4: Engagement action bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-outline-variant/50 px-4 py-2.5 sm:px-5">
        <div className="flex items-center gap-2">
          <div
            role="group"
            aria-label={`Vote on ${item.tripName}`}
            data-cy={`feed-vote-pill-${item.tripId}`}
            className="inline-flex items-center rounded-full border border-outline-variant/60 bg-surface-container p-0.5"
          >
            <button
              type="button"
              data-cy={`feed-upvote-${item.tripId}`}
              aria-label="Upvote itinerary"
              aria-pressed={hasUpvoted}
              disabled={isVoting}
              onClick={() => onVote(item.tripId, true)}
              className={`inline-flex size-9 cursor-pointer items-center justify-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-50 ${
                hasUpvoted
                  ? 'bg-primary-container text-on-primary-container'
                  : 'text-on-surface-variant hover:bg-primary/10 hover:text-primary'
              }`}
            >
              <ArrowBigUp
                aria-hidden
                size={19}
                strokeWidth={2}
                fill={hasUpvoted ? 'currentColor' : 'none'}
              />
            </button>

            <Text
              as="span"
              variant="label"
              data-cy={`feed-vote-count-${item.tripId}`}
              className={`min-w-7 px-1 text-center tabular-nums ${
                hasUpvoted
                  ? 'text-primary'
                  : hasDownvoted
                    ? 'text-error'
                    : 'text-on-surface'
              }`}
            >
              {votes}
            </Text>

            <button
              type="button"
              data-cy={`feed-downvote-${item.tripId}`}
              aria-label="Downvote itinerary"
              aria-pressed={hasDownvoted}
              disabled={isVoting}
              onClick={() => onVote(item.tripId, false)}
              className={`inline-flex size-9 cursor-pointer items-center justify-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-50 ${
                hasDownvoted
                  ? 'bg-error-container text-on-error-container'
                  : 'text-on-surface-variant hover:bg-error/10 hover:text-error'
              }`}
            >
              <ArrowBigDown
                aria-hidden
                size={19}
                strokeWidth={2}
                fill={hasDownvoted ? 'currentColor' : 'none'}
              />
            </button>
          </div>

          <Button
            variant="ghost"
            size="sm"
            data-cy={`feed-share-${item.tripId}`}
            disabled={isCopyingLink}
            leadingIcon={<Share2 aria-hidden size={16} />}
            onClick={() => void handleCopyLink()}
          >
            Share
          </Button>
        </div>

        <Link
          to={detailPath}
          data-cy={`feed-open-${item.tripId}`}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-label text-primary transition-colors hover:bg-primary/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <span>View itinerary</span>
          <ArrowRight aria-hidden size={16} />
        </Link>
      </div>
    </article>
  );
};

export default ItineraryFeedCard;
