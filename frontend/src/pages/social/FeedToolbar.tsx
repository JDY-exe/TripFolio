import { ArrowBigUp, Clock, Search, UsersRound, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button, IconButton, TextField } from '../../components/common';
import type { FeedScope, FeedSort } from '../../queries/itineraries';

interface FeedToolbarProps {
  locationInput: string;
  locationFilter: string;
  scope: FeedScope;
  sort: FeedSort;
  highlightSearch: boolean;
  searchOnboardingPopover?: ReactNode;
  onLocationInputChange: (value: string) => void;
  onLocationSubmit: () => void;
  onClearLocation: () => void;
  onScopeChange: (scope: FeedScope) => void;
  onSortChange: (sort: FeedSort) => void;
}

const segmentButtonClasses =
  'inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-full px-2.5 text-xs font-medium text-on-surface-variant transition-colors hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary aria-pressed:bg-primary aria-pressed:text-on-primary aria-pressed:shadow-xs sm:gap-1.5 sm:px-3.5 sm:text-label';

/**
 * Renders the sticky social-feed discovery toolbar with persistent location search
 * and deterministic audience (`All` / `Friends`) and ordering (`Top` / `Newest`) controls.
 *
 * @param props - Controlled filter values, change handlers, and optional onboarding spotlight.
 * @returns A sticky toolbar above the public itinerary stream.
 */
const FeedToolbar = ({
  locationInput,
  locationFilter,
  scope,
  sort,
  highlightSearch,
  searchOnboardingPopover,
  onLocationInputChange,
  onLocationSubmit,
  onClearLocation,
  onScopeChange,
  onSortChange,
}: FeedToolbarProps) => {
  const hasClearableLocation =
    locationInput.trim().length > 0 || locationFilter.length > 0;
  const hasUnappliedSearch = locationInput.trim() !== locationFilter;

  return (
    <div
      data-cy="feed-toolbar"
      className={`sticky top-0 -mx-2 mb-5 border-b border-outline-variant/40 bg-surface/92 px-2 py-2.5 backdrop-blur-md ${highlightSearch ? 'z-[50]' : 'z-10'}`}
    >
      <div className="relative">
        <form
          role="search"
          aria-label="Filter itineraries by location"
          className="flex items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            onLocationSubmit();
          }}
        >
          <div className="relative min-w-0 flex-1">
            <TextField
              id="social-location-search"
              data-cy="feed-location-search"
              label="Search by location"
              hideLabel
              type="text"
              placeholder="Search by city, country, or region..."
              leadingIcon={<Search aria-hidden size={18} />}
              value={locationInput}
              onChange={(event) => onLocationInputChange(event.target.value)}
              className="rounded-full pr-11"
            />
            {hasClearableLocation && (
              <div className="absolute right-1.5 top-1/2 -translate-y-1/2">
                <IconButton
                  size="sm"
                  variant="ghost"
                  label="Clear location search"
                  data-cy="feed-location-clear-input"
                  icon={<X aria-hidden size={16} />}
                  onClick={onClearLocation}
                />
              </div>
            )}
          </div>

          {hasUnappliedSearch && (
            <Button
              type="submit"
              size="sm"
              data-cy="feed-location-submit"
              className="shrink-0"
            >
              Search
            </Button>
          )}
        </form>

        {searchOnboardingPopover}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <div
          role="group"
          aria-label="Feed audience"
          className="inline-flex items-center gap-1 rounded-full bg-surface-container p-1"
        >
          <button
            type="button"
            data-cy="feed-scope-all"
            aria-pressed={scope === 'all'}
            onClick={() => onScopeChange('all')}
            className={segmentButtonClasses}
          >
            All
          </button>
          <button
            type="button"
            data-cy="feed-scope-friends"
            aria-pressed={scope === 'friends'}
            onClick={() => onScopeChange('friends')}
            className={segmentButtonClasses}
          >
            <UsersRound aria-hidden size={15} />
            Friends
          </button>
        </div>

        <div
          role="group"
          aria-label="Sort itineraries"
          className="inline-flex items-center gap-1 rounded-full bg-surface-container p-1"
        >
          <button
            type="button"
            data-cy="feed-sort-top"
            aria-pressed={sort === 'top'}
            onClick={() => onSortChange('top')}
            className={segmentButtonClasses}
          >
            <ArrowBigUp aria-hidden size={16} />
            Top
          </button>
          <button
            type="button"
            data-cy="feed-sort-recent"
            aria-pressed={sort === 'recent'}
            onClick={() => onSortChange('recent')}
            className={segmentButtonClasses}
          >
            <Clock aria-hidden size={15} />
            Newest
          </button>
        </div>
      </div>
    </div>
  );
};

export default FeedToolbar;
