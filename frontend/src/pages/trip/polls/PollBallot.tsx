import { useEffect, useState } from 'react';
import { Ellipsis, Pencil, SquareCheck, Trash2, Vote } from 'lucide-react';
import { Button, DropdownMenu, Modal, Text } from '../../../components/common';
import { useAuth } from '../../../contexts/AuthContext';
import {
  useCancelPoll,
  useClosePoll,
  useRemovePollVote,
  useSubmitPollVote,
  type Poll,
} from '../../../queries/polls';
import { getApiErrorMessage } from '../../../utils/api';
import { formatPollTimeRemaining } from './pollSchedule';
import { getWinningProposal } from './pollValidation';
import PollOptionCard from './PollOptionCard';

interface PollBallotProps {
  poll: Poll;
  archived?: boolean;
  tripId: string;
  canVote: boolean;
  canEdit: boolean;
  canClose: boolean;
  onEdit: () => void;
}
const timeFormat = new Intl.DateTimeFormat(undefined, {
  timeZone: 'UTC',
  hour: 'numeric',
  minute: '2-digit',
});

/** Renders a day-bound poll with event-style choices and organizer actions in a menu. @param props Poll, member permissions, and editing callback. @returns Proposal cards, voting controls, and a resolution confirmation. */
const PollBallot = ({
  poll,
  tripId,
  canVote,
  canEdit,
  canClose,
  onEdit,
  archived = false,
}: PollBallotProps) => {
  const { user } = useAuth();
  const vote = useSubmitPollVote(tripId);
  const removeVote = useRemovePollVote(tripId, user?.id);
  const close = useClosePoll(tripId);
  const cancel = useCancelPoll(tripId);
  const existing = poll.votes.find(
    (ballot) => ballot.userId === user?.id,
  )?.optionId;
  const [selection, setSelection] = useState('');
  const [confirmation, setConfirmation] = useState<'close' | 'cancel' | null>(
    null,
  );
  const [error, setError] = useState('');
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const expired = Date.parse(poll.expiresAt) <= now;
  const open = poll.status === 'active' && !expired && !archived;
  const pending =
    vote.isPending ||
    removeVote.isPending ||
    close.isPending ||
    cancel.isPending;
  const selectable = canVote && open && !existing && !pending;
  const winner = getWinningProposal(poll);

  /** Submits the selected proposal and preserves it when saving fails. @returns A promise settling after the vote. */
  const submit = async () => {
    setError('');
    try {
      await vote.mutateAsync({ pollId: poll._id, optionId: selection });
    } catch (failure) {
      setError(
        getApiErrorMessage(failure, 'Could not save your vote. Try again.'),
      );
    }
  };
  /** Clears the member's ballot optimistically, restoring it on server failure. @returns A promise settling after removal. */
  const remove = async () => {
    setSelection('');
    setError('');
    try {
      await removeVote.mutateAsync(poll._id);
    } catch (failure) {
      setError(
        getApiErrorMessage(failure, 'Could not remove your vote. Try again.'),
      );
    }
  };
  /** Confirms early resolution or cancellation without losing retry feedback. @returns A promise settling after the organizer action. */
  const confirm = async () => {
    setError('');
    try {
      if (confirmation === 'close') await close.mutateAsync(poll._id);
      if (confirmation === 'cancel') await cancel.mutateAsync(poll._id);
      setConfirmation(null);
    } catch (failure) {
      setError(
        getApiErrorMessage(failure, 'Could not update the poll. Try again.'),
      );
    }
  };
  return (
    <>
      <article
        data-itinerary-poll
        id={`poll-${poll._id}`}
        data-cy={`poll-card-${poll._id}`}
        className="space-y-4 rounded-3xl bg-surface-container-low p-4 sm:p-5"
      >
        <header className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <Text as="h4" variant="title" className="break-words">
              {poll.question}
            </Text>
            <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
              <span
                data-cy="poll-badge"
                className="inline-flex items-center gap-1.5 rounded-full bg-primary-container px-2.5 py-0.5 text-xs font-medium text-on-primary-container"
              >
                <Vote aria-hidden size={14} />
                Group poll
              </span>
              <Text as="span" variant="caption" className="tabular-nums">
                <time dateTime={poll.startTime}>
                  {timeFormat.format(new Date(poll.startTime))}
                </time>
                {' – '}
                <time dateTime={poll.endTime}>
                  {timeFormat.format(new Date(poll.endTime))}
                </time>
              </Text>
            </div>
          </div>
          {open && (canClose || canEdit) && (
            <DropdownMenu
              label="Poll actions"
              data-cy={`poll-actions-${poll._id}`}
              icon={<Ellipsis aria-hidden size={20} />}
              items={
                pending
                  ? []
                  : [
                      ...(canClose
                        ? [
                            {
                              label: 'End poll',
                              icon: <SquareCheck aria-hidden size={18} />,
                              dataCy: 'poll-end',
                              onSelect: () => setConfirmation('close'),
                            },
                          ]
                        : []),
                      ...(canEdit
                        ? [
                            {
                              label: 'Edit poll',
                              icon: <Pencil aria-hidden size={18} />,
                              dataCy: 'poll-edit',
                              onSelect: onEdit,
                            },
                          ]
                        : []),
                      ...(canClose
                        ? [
                            {
                              label: 'Cancel poll',
                              icon: <Trash2 aria-hidden size={18} />,
                              tone: 'danger' as const,
                              dataCy: 'poll-cancel',
                              onSelect: () => setConfirmation('cancel'),
                            },
                          ]
                        : []),
                    ]
              }
            />
          )}
        </header>
        <fieldset className="min-w-0 space-y-2">
          <legend className="sr-only">Choose an event</legend>
          {poll.options.map((option) => (
            <PollOptionCard
              key={option._id}
              tripId={tripId}
              pollId={poll._id}
              option={option}
              selected={(existing || selection) === option._id}
              selectable={selectable}
              onSelect={() => setSelection(option._id)}
              count={
                poll.votes.filter((ballot) => ballot.optionId === option._id)
                  .length
              }
              total={poll.votes.length}
            />
          ))}
        </fieldset>
        <footer className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 pt-1">
          {open && (
            <Text
              data-cy="poll-voting-ends"
              variant="caption"
              color="muted"
              className="tabular-nums"
            >
              Voting ends in{' '}
              <time
                dateTime={poll.expiresAt}
                title={new Date(poll.expiresAt).toLocaleString()}
              >
                {formatPollTimeRemaining(poll.expiresAt, now)}
              </time>
            </Text>
          )}
          {expired && !archived && (
            <Text
              data-cy="poll-voting-ends"
              role="status"
              variant="caption"
              color="muted"
            >
              Voting ended · adding event
            </Text>
          )}
          {archived && (
            <Text data-cy="poll-voting-ends" variant="caption" color="muted">
              Voting closed
            </Text>
          )}
          {canVote && open && !existing && (
            <Button
              className="ml-auto"
              data-cy="poll-submit-vote"
              disabled={pending || !selection}
              onClick={() => void submit()}
            >
              {vote.isPending ? 'Saving vote…' : 'Submit vote'}
            </Button>
          )}
          {canVote && open && existing && (
            <Button
              className="ml-auto"
              variant="ghost"
              data-cy="poll-remove-vote"
              disabled={pending}
              onClick={() => void remove()}
            >
              Remove vote
            </Button>
          )}
        </footer>
        {error && !confirmation && (
          <Text role="alert" color="error">
            {error}
          </Text>
        )}
      </article>
      <Modal
        open={Boolean(confirmation)}
        onClose={() => {
          setConfirmation(null);
          setError('');
        }}
        title={
          confirmation === 'cancel'
            ? 'Cancel this poll?'
            : 'End poll and add the event?'
        }
        dismissDisabled={pending}
        footer={
          <>
            <Button
              variant="secondary"
              disabled={pending}
              onClick={() => setConfirmation(null)}
            >
              Keep voting
            </Button>
            <Button
              variant={confirmation === 'cancel' ? 'danger' : 'primary'}
              data-cy="poll-confirm-action"
              disabled={pending}
              onClick={() => void confirm()}
            >
              {pending
                ? 'Saving…'
                : confirmation === 'cancel'
                  ? 'Cancel poll'
                  : 'End poll & add event'}
            </Button>
          </>
        }
      >
        {confirmation === 'close' && (
          <>
            <Text variant="title">{winner.title}</Text>
            <Text className="mt-2">
              {timeFormat.format(new Date(poll.startTime))} –{' '}
              {timeFormat.format(new Date(poll.endTime))}
            </Text>
            <Text color="muted" className="mt-3">
              The leading option will be added to this day. The latest votes
              determine the final result.
            </Text>
          </>
        )}
        {confirmation === 'cancel' && (
          <Text>Voting will stop. No event will be added.</Text>
        )}
        {error && (
          <Text role="alert" color="error" className="mt-3">
            {error}
          </Text>
        )}
      </Modal>
    </>
  );
};
export default PollBallot;
