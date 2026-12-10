import { CalendarDays, ListChecks, Plus } from 'lucide-react';
import { useItineraryPolls } from '../polls/ItineraryPolls';
import PollBallot from '../polls/PollBallot';
import { useState } from 'react';
import { DropdownMenu, Skeleton, Text } from '../../../components/common';
import type { EventData } from '../../../queries/events';
import AddNewEventCard from './AddNewEventCard';
import EventCard from './EventCard';
import EventSkeletonCard from './EventSkeletonCard';

interface ItineraryDaySectionProps {
  date: string;
  dayNumber: number;
  showDayNumber: boolean;
  onToggleDayDisplay: () => void;
  events: EventData[];
  eventsLoading: boolean;
  itineraryId: string;
  startDate: string;
  endDate: string;
  onDeleteEvent?: (event: EventData) => void;
  onEventSaved?: () => void;
  readOnly?: boolean;
  onboardingActive?: boolean;
  onboardingStep?: number;
  onboardingNext?: () => void;
  onboardingFinish?: () => void;
  onboardingError?: string | null;
  onboardingSaving?: boolean;
}

/** Displays one trip day, its events, and controls for adding or editing them.
 * @param props - The day's date, events, trip bounds, and event actions.
 * @returns A complete day section in the itinerary.
 */
const ItineraryDaySection = ({
  date,
  dayNumber,
  showDayNumber,
  onToggleDayDisplay,
  events,
  eventsLoading,
  itineraryId,
  startDate,
  endDate,
  onDeleteEvent,
  onEventSaved,
  readOnly = false,
  onboardingActive = false,
  onboardingStep = 0,
  onboardingNext,
  onboardingFinish,
  onboardingError,
  onboardingSaving = false,
}: ItineraryDaySectionProps) => {
  const [eventBeingEdited, setEventBeingEdited] = useState<EventData | null>(
    null,
  );

  const pollContext = useItineraryPolls();
  const dayPolls = (pollContext?.polls ?? []).filter(
    (poll) => poll.status === 'active' && poll.startTime.slice(0, 10) === date,
  );
  const timeline = [
    ...events.map((event) => ({
      kind: 'event' as const,
      event,
      startTime: event.startTime,
      id: event._id,
    })),
    ...dayPolls.map((poll) => ({
      kind: 'poll' as const,
      poll,
      startTime: poll.startTime,
      id: poll._id,
    })),
  ].sort(
    (a, b) =>
      a.startTime.localeCompare(b.startTime) || a.id.localeCompare(b.id),
  );
  const day = new Date(`${date}T00:00:00Z`);
  const month = day.toLocaleDateString('en-US', {
    timeZone: 'UTC',
    month: 'short',
  });
  const weekday = day.toLocaleDateString('en-US', {
    timeZone: 'UTC',
    weekday: 'long',
  });

  return (
    <section
      data-itinerary-date={date}
      aria-label={`${weekday}, ${month} ${day.getUTCDate()}`}
      className={
        readOnly
          ? undefined
          : 'mb-8 border-b border-outline-variant/40 pb-8 last:mb-0 last:border-b-0 last:pb-0'
      }
    >
      {onboardingActive && onboardingStep === 0 && dayNumber === 1 && (
        <div className="relative z-[50] mb-4 rounded-xl bg-surface p-5 ring-4 ring-primary shadow-xl">
          <Text as="h3" variant="title">
            Your trip calendar
          </Text>
          <Text color="muted" className="mt-2">
            These sections represent each day of your trip, from your start date
            through your end date. You can organize your plans and events under
            the day they belong to.
          </Text>
          <div className="mt-4 flex justify-end">
            <button onClick={onboardingNext}>Next</button>
          </div>
        </div>
      )}
      <div className="flex items-start gap-4">
        <button
          data-cy={`day-toggle-${date}`}
          type="button"
          aria-label={
            showDayNumber
              ? `Show date for day ${dayNumber}`
              : `Show day number for ${weekday}, ${month} ${day.getUTCDate()}`
          }
          aria-pressed={showDayNumber}
          onClick={onToggleDayDisplay}
          className="flex h-20 w-16 shrink-0 cursor-pointer flex-col items-center justify-center rounded-t-full rounded-b-2xl bg-primary-container text-on-primary-container focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <span className="text-xs font-medium uppercase tracking-wider">
            {showDayNumber ? 'Day' : month}
          </span>
          <span className="mt-0.5 text-3xl leading-none tracking-tight">
            {showDayNumber
              ? dayNumber
              : String(day.getUTCDate()).padStart(2, '0')}
          </span>
        </button>
        <div className="min-w-0 pt-1">
          <Text as="h3" variant="title">
            {weekday}
          </Text>
          {eventsLoading && <Skeleton className="mt-2 h-3 w-16" />}
          {!eventsLoading && (
            <Text color="muted" variant="caption" className="mt-1">
              {events.length} {events.length === 1 ? 'event' : 'events'}
              {dayPolls.length > 0 &&
                ` · ${dayPolls.length} ${dayPolls.length === 1 ? 'poll' : 'polls'}`}
            </Text>
          )}
        </div>
      </div>
      {eventsLoading && (
        <div className="mt-6">
          <EventSkeletonCard />
        </div>
      )}
      {timeline.length > 0 && (
        <div className="mt-6 flex flex-col gap-4">
          {timeline.map((item) => {
            const sourcePoll =
              item.kind === 'event'
                ? pollContext?.polls.find(
                    (poll) =>
                      poll._id === item.event.sourcePollId &&
                      poll.status === 'closed',
                  )
                : undefined;
            return (
              <div key={`${item.kind}-${item.id}`}>
                {item.kind === 'event' && (
                  <EventCard
                    event={item.event}
                    onEdit={readOnly ? undefined : setEventBeingEdited}
                    onDelete={onDeleteEvent}
                    onViewPollResults={
                      sourcePoll && pollContext
                        ? () => pollContext.showResults(sourcePoll)
                        : undefined
                    }
                    readOnly={readOnly}
                  />
                )}
                {item.kind === 'poll' && pollContext && (
                  <PollBallot
                    archived={pollContext.trip.archived}
                    poll={item.poll}
                    tripId={pollContext.trip._id}
                    canVote={pollContext.canVote}
                    canEdit={
                      pollContext.canCreate &&
                      item.poll.createdBy === pollContext.userId &&
                      item.poll.votes.length === 0 &&
                      !item.poll.votingStartedAt
                    }
                    canClose={
                      !pollContext.trip.archived &&
                      (item.poll.createdBy === pollContext.userId ||
                        pollContext.trip.currentUserRole === 'owner')
                    }
                    onEdit={() => pollContext.edit(item.poll)}
                  />
                )}
              </div>
            );
          })}
        </div>
      )}
      {!readOnly && eventBeingEdited && (
        <AddNewEventCard
          key={eventBeingEdited._id}
          itineraryId={itineraryId}
          startDate={startDate}
          endDate={endDate}
          date={date}
          event={eventBeingEdited}
          onClose={() => setEventBeingEdited(null)}
          onCreated={() => onEventSaved?.()}
        />
      )}
      {!readOnly && !eventsLoading && (
        <div className="mt-4 grid justify-items-center">
          <AddNewEventCard
            renderTrigger={(openEditor) => (
              <DropdownMenu
                label={`Add to day ${dayNumber}`}
                triggerLabel="Add to day"
                icon={<Plus aria-hidden size={18} />}
                data-cy={`add-to-day-${date}`}
                className={
                  onboardingActive && onboardingStep === 1 && dayNumber === 1
                    ? 'z-[50] rounded-full bg-surface ring-4 ring-primary'
                    : undefined
                }
                items={[
                  {
                    label: 'Event',
                    icon: <CalendarDays aria-hidden size={18} />,
                    dataCy: `add-event-${date}`,
                    onSelect: openEditor,
                  },
                  ...(pollContext?.canCreate
                    ? [
                        {
                          label: 'Group poll',
                          icon: <ListChecks aria-hidden size={18} />,
                          dataCy: `create-poll-${date}`,
                          onSelect: () => pollContext.create(date),
                        },
                      ]
                    : []),
                ]}
              />
            )}
            itineraryId={itineraryId}
            startDate={startDate}
            endDate={endDate}
            date={date}
            onCreated={() => onEventSaved?.()}
            onboardingActive={onboardingActive && dayNumber === 1}
            onboardingStep={onboardingStep}
            onboardingNext={onboardingNext}
            onboardingFinish={onboardingFinish}
            onboardingError={onboardingError}
            onboardingSaving={onboardingSaving}
          />
        </div>
      )}
    </section>
  );
};

export default ItineraryDaySection;
