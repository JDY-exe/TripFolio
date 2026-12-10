import { Skeleton } from '../../components/common';

/**
 * Renders a structural loading placeholder matching the 4-zone geometry of `ItineraryFeedCard`.
 * Keeps vertical dimensions steady while initial or paginated feed records load.
 *
 * @returns A decorative feed card skeleton.
 */
const FeedCardSkeleton = () => (
  <div
    aria-hidden="true"
    data-cy="feed-card-skeleton"
    className="overflow-hidden rounded-panel border border-outline-variant/60 bg-surface-container-low"
  >
    <div className="flex items-center gap-3 px-4 py-3.5 sm:px-5">
      <Skeleton className="size-10 shrink-0 rounded-full" />
      <div className="flex-1 space-y-2">
        <Skeleton className="h-3.5 w-32" />
        <Skeleton className="h-3 w-20" />
      </div>
      <Skeleton className="size-8 rounded-full" />
    </div>

    <Skeleton className="aspect-video w-full rounded-none" />

    <div className="space-y-3 px-4 pt-4 pb-3.5 sm:px-5">
      <Skeleton className="h-6 w-2/3" />
      <div className="space-y-2">
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-5/6" />
      </div>
      <div className="flex flex-wrap gap-4 pt-1">
        <Skeleton className="h-4 w-36" />
        <Skeleton className="h-4 w-20" />
        <Skeleton className="h-4 w-24" />
      </div>
    </div>

    <div className="flex items-center justify-between gap-3 border-t border-outline-variant/50 px-4 py-2.5 sm:px-5">
      <div className="flex items-center gap-2">
        <Skeleton className="h-9 w-28 rounded-full" />
        <Skeleton className="h-9 w-20 rounded-full" />
      </div>
      <Skeleton className="h-9 w-28 rounded-full" />
    </div>
  </div>
);

export default FeedCardSkeleton;
