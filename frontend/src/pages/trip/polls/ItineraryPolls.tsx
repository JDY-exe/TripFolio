import { createContext, useContext, useState, type ReactNode } from 'react';
import { Button, Modal, Text } from '../../../components/common';
import { useAuth } from '../../../contexts/AuthContext';
import {
  useCreatePoll,
  usePolls,
  useUpdatePoll,
  type Poll,
} from '../../../queries/polls';
import { useItinerary } from '../../../queries/itineraries';
import type { TripDetails } from '../../../queries/trips';
import CreatePollModal from './CreatePollModal';
import PollResults from './PollResults';

interface PollContextValue {
  polls: Poll[];
  trip: TripDetails;
  canCreate: boolean;
  canVote: boolean;
  userId?: string;
  create: (date: string) => void;
  edit: (poll: Poll) => void;
  showResults: (poll: Poll) => void;
  pending: boolean;
  failed: boolean;
  retry: () => void;
}
const PollContext = createContext<PollContextValue | null>(null);
/** Reads optional member poll context; public and printed itineraries have none. @returns Member poll data or null. */
// Context and its consumer intentionally share the provider module.
// eslint-disable-next-line react-refresh/only-export-components
export const useItineraryPolls = () => useContext(PollContext);

/** Loads shared poll state once for either member itinerary layout. @param props Trip and itinerary children. @returns Context, creation/editing form, and final results dialog. */
export const ItineraryPollProvider = ({
  trip,
  children,
}: {
  trip: TripDetails;
  children: ReactNode;
}) => {
  const { user } = useAuth();
  const { itinerary } = useItinerary(trip._id);
  const query = usePolls(trip._id, itinerary?._id);
  const createPoll = useCreatePoll(trip._id);
  const updatePoll = useUpdatePoll(trip._id);
  const [draft, setDraft] = useState<{ date: string; poll?: Poll } | null>(
    null,
  );
  const [result, setResult] = useState<Poll | null>(null);
  const canCreate =
    !trip.archived &&
    (trip.currentUserRole === 'owner' || trip.currentUserRole === 'editor');
  return (
    <PollContext.Provider
      value={{
        polls: query.data ?? [],
        trip,
        userId: user?.id,
        canCreate,
        canVote: !trip.archived && Boolean(trip.currentUserRole),
        create: (date) => setDraft({ date }),
        edit: (poll) => setDraft({ date: poll.startTime.slice(0, 10), poll }),
        showResults: setResult,
        pending: query.isPending,
        failed: query.isError,
        retry: () => {
          void query.refetch();
        },
      }}
    >
      {children}
      {draft && (
        <CreatePollModal
          key={draft.poll?._id ?? draft.date}
          open
          date={draft.date}
          startDate={trip.startDate}
          endDate={trip.endDate}
          initialPoll={draft.poll}
          onClose={() => setDraft(null)}
          onCreate={async (input) => {
            if (draft.poll)
              await updatePoll.mutateAsync({ pollId: draft.poll._id, input });
            else await createPoll.mutateAsync(input);
          }}
        />
      )}
      {result && (
        <Modal
          open
          title={result.question}
          onClose={() => setResult(null)}
          footer={
            <Button variant="secondary" onClick={() => setResult(null)}>
              Close
            </Button>
          }
        >
          <PollResults poll={result} />
        </Modal>
      )}
    </PollContext.Provider>
  );
};
/** Displays non-blocking poll loading or recovery feedback above itinerary days. @returns Poll status, if needed. */
export const ItineraryPollNotice = () => {
  const context = useItineraryPolls();
  if (!context) return null;
  return (
    <>
      {context.pending && (
        <Text role="status" color="muted" className="mb-4">
          Loading itinerary polls…
        </Text>
      )}
      {context.failed && (
        <div role="alert" className="mb-5 flex flex-wrap items-center gap-3">
          <Text color="error">
            Could not refresh polls. Your events are still available.
          </Text>
          <Button size="sm" variant="outline" onClick={context.retry}>
            Retry polls
          </Button>
        </div>
      )}
    </>
  );
};
