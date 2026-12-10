import { useEffect, useId, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { Button, Text } from '../../../components/common';
import { usePollOptionPhoto, type PollProposal } from '../../../queries/polls';
import EventPhoto from '../itinerary/EventPhoto';
import PollReferenceLink from './PollReferenceLink';

interface PollOptionCardProps {
  tripId: string;
  pollId: string;
  option: PollProposal;
  selected: boolean;
  selectable?: boolean;
  onSelect?: () => void;
  count: number;
  total: number;
  winner?: boolean;
}

/** Presents a proposal as a compact image row, with an optional ballot and expandable details. @param props Proposal, selection, vote totals, and permissions. @returns A photo card with animated vote progress and accessible detail disclosure. */
const PollOptionCard = ({
  tripId,
  pollId,
  option,
  selected,
  selectable = false,
  onSelect,
  count,
  total,
  winner = false,
}: PollOptionCardProps) => {
  const [expanded, setExpanded] = useState(false);
  const [visible, setVisible] = useState(false);
  const [failedPhoto, setFailedPhoto] = useState<string | null>(null);
  const cardRef = useRef<HTMLElement>(null);
  const detailsId = useId();
  const query = usePollOptionPhoto(
    tripId,
    pollId,
    option._id,
    option.placeId,
    visible,
  );
  const photo =
    query.data?.photo?.url === failedPhoto ? null : (query.data?.photo ?? null);
  const hasDetails = Boolean(option.notes || option.referenceUrl || photo);
  const percentage = total === 0 ? 0 : Math.round((count / total) * 100);
  const placeUrl = new URL('https://www.google.com/maps/search/');
  placeUrl.searchParams.set('api', '1');
  placeUrl.searchParams.set('query', option.title);
  if (option.placeId)
    placeUrl.searchParams.set('query_place_id', option.placeId);

  useEffect(() => {
    if (!option.placeId || !cardRef.current) return;
    if (!('IntersectionObserver' in window)) {
      const timer = setTimeout(() => setVisible(true), 0);
      return () => clearTimeout(timer);
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '240px' },
    );
    observer.observe(cardRef.current);
    return () => observer.disconnect();
  }, [option.placeId]);

  return (
    <article
      ref={cardRef}
      data-cy={`poll-option-${option._id}`}
      data-selected={selected}
      className={`grid grid-cols-[clamp(4rem,18%,5.25rem)_minmax(0,1fr)] overflow-hidden rounded-xl bg-surface-container-high ${selected ? 'ring-2 ring-primary' : ''}`}
    >
      <div className="relative min-h-[5.25rem] overflow-hidden">
        <EventPhoto
          key={photo?.url ?? 'placeholder'}
          photo={photo}
          placeUrl={placeUrl.toString()}
          loading={Boolean(option.placeId && visible && query.isPending)}
          title={option.title}
          onError={() => setFailedPhoto(photo?.url ?? null)}
        />
      </div>
      <div className="relative isolate flex min-w-0 flex-col justify-center px-3 py-1.5 sm:px-4">
        <div
          aria-hidden
          data-cy={`poll-option-bar-${option._id}`}
          className={`pointer-events-none absolute inset-0 -z-10 origin-left motion-safe:animate-[poll-bar-enter_500ms_cubic-bezier(0.16,1,0.3,1)] motion-safe:transition-[transform,background-color] motion-safe:duration-500 motion-safe:ease-[cubic-bezier(0.16,1,0.3,1)] ${selected || winner ? 'bg-primary/15' : 'bg-on-surface/10'}`}
          style={{ transform: `scaleX(${percentage / 100})` }}
        />
        <div className="flex items-center justify-between gap-2">
          {selectable && (
            <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 py-1">
              <input
                className="size-4 shrink-0 accent-primary"
                type="radio"
                name={`poll-${pollId}`}
                value={option._id}
                checked={selected}
                onChange={onSelect}
              />
              <Text
                as="span"
                variant="body"
                className="min-w-0 break-words text-lg leading-snug"
              >
                {option.title}
              </Text>
            </label>
          )}
          {!selectable && (
            <div className="flex min-w-0 items-center gap-2 py-1">
              <Text
                as="h5"
                variant="body"
                className="min-w-0 break-words text-lg leading-snug"
              >
                {option.title}
              </Text>
            </div>
          )}
          <Text as="span" variant="label" className="shrink-0 tabular-nums">
            {percentage}%
          </Text>
        </div>
        <div className="flex flex-wrap items-center gap-x-2">
          <Text variant="caption" color="muted">
            {count} {count === 1 ? 'vote' : 'votes'}
          </Text>
          {winner && (
            <Text variant="caption" color="primary">
              Winner
            </Text>
          )}
          {hasDetails && (
            <Button
              data-cy={`poll-option-details-${option._id}`}
              variant="ghost"
              size="sm"
              className="ml-auto"
              aria-expanded={expanded}
              aria-controls={detailsId}
              onClick={() => setExpanded((current) => !current)}
              trailingIcon={
                <ChevronDown
                  aria-hidden
                  size={16}
                  className={`motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-standard ${expanded ? 'rotate-180' : ''}`}
                />
              }
            >
              Details
            </Button>
          )}
        </div>
      </div>
      {hasDetails && (
        <div
          id={detailsId}
          aria-hidden={!expanded}
          inert={!expanded}
          className={`col-span-full grid min-h-0 overflow-hidden motion-safe:transition-[grid-template-rows,opacity,visibility] motion-safe:duration-300 motion-safe:ease-standard ${expanded ? 'visible grid-rows-[1fr] opacity-100' : 'invisible grid-rows-[0fr] opacity-0'}`}
        >
          <div className="min-h-0 overflow-hidden">
            <div
              className={`space-y-3 border-t border-outline-variant/60 px-4 py-3 motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-standard ${expanded ? 'translate-y-0' : '-translate-y-2'}`}
            >
              {option.notes && (
                <Text
                  color="muted"
                  className="whitespace-pre-wrap break-words text-sm"
                >
                  {option.notes}
                </Text>
              )}
              {option.referenceUrl && (
                <PollReferenceLink
                  option={option.title}
                  url={option.referenceUrl}
                />
              )}
              {photo && (
                <Text variant="caption" color="muted">
                  {photo.authorAttributions.map((author, index) => (
                    <span key={`${author.displayName}-${index}`}>
                      {index > 0 && ', '}
                      {author.uri && (
                        <a
                          href={author.uri}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="underline underline-offset-2"
                        >
                          {author.displayName}
                        </a>
                      )}
                      {!author.uri && author.displayName}{' '}
                    </span>
                  ))}
                  <a
                    href={photo.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline underline-offset-2"
                  >
                    View original on Google Maps
                  </a>
                </Text>
              )}
            </div>
          </div>
        </div>
      )}
    </article>
  );
};
export default PollOptionCard;
