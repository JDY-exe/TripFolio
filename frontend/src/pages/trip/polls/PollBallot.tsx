import { useState } from 'react';
import { Check } from 'lucide-react';
import { Button, Text, displayAlert } from '../../../components/common';
import { useAuth } from '../../../contexts/AuthContext';
import {
  useClosePoll,
  useSubmitPollVote,
  type Poll,
} from '../../../queries/polls';
import { getApiErrorMessage } from '../../../utils/api';
import PollReferenceLink from './PollReferenceLink';
import { getPollWinnerIndexes } from './pollValidation';

interface PollBallotProps {
  poll: Poll;
  tripId: string;
  readOnly: boolean;
  canEdit: boolean;
  canClose: boolean;
  onEdit: () => void;
}

/**
 * Renders the poll ballot, results, and edit controls for one poll card.
 * @param props - Poll data and trip-level permissions.
 * @returns Interactive option radios, result bars, and voting actions.
 */
const PollBallot = ({
  poll,
  tripId,
  readOnly,
  canEdit,
  canClose,
  onEdit,
}: PollBallotProps) => {
  const { user } = useAuth();
  const submitVote = useSubmitPollVote(tripId, user?.id);
  const closePoll = useClosePoll(tripId);
  const existingVote = poll.votes?.find(
    (vote) => String(vote.userId) === user?.id,
  )?.optionIndex;
  const [selectedOption, setSelectedOption] = useState<number | null>(
    existingVote ?? null,
  );
  const [showBallot, setShowBallot] = useState(existingVote === undefined);

  const voteCounts = poll.options.map(
    (_, index) =>
      poll.votes?.filter((vote) => vote.optionIndex === index).length ?? 0,
  );
  const totalVotes = voteCounts.reduce((total, count) => total + count, 0);
  const isClosed = poll.status === 'closed';
  const isExpired =
    poll.expiresAt !== undefined &&
    poll.expiresAt !== null &&
    new Date(poll.expiresAt).getTime() <= Date.now();
  const votingDisabled = isClosed || isExpired;
  const winnerIndexes = isClosed
    ? getPollWinnerIndexes(poll.options, poll.votes)
    : [];

  /**
   * Submits the selected option or changes the user's existing ballot.
   * @returns A promise that settles after the vote mutation completes.
   */
  const handleSubmit = async () => {
    if (selectedOption === null) return;
    try {
      await submitVote.mutateAsync({
        pollId: poll._id,
        optionIndex: selectedOption,
      });
      setShowBallot(false);
      displayAlert({
        message:
          existingVote === undefined ? 'Vote submitted.' : 'Vote changed.',
        tone: 'success',
      });
    } catch (error) {
      displayAlert({
        message: getApiErrorMessage(error, 'Could not submit your vote.'),
        tone: 'error',
      });
    }
  };

  return (
    <div className="mt-4">
      {showBallot && readOnly === false && votingDisabled === false && (
        <fieldset className="grid gap-2">
          <legend className="sr-only">Poll options</legend>
          {poll.options.map((option, index) => (
            <label
              key={`${poll._id}-${index}`}
              className="flex cursor-pointer items-center gap-3 rounded-xl bg-surface-container px-4 py-3"
            >
              <input
                type="radio"
                name={`poll-${poll._id}`}
                value={index}
                checked={selectedOption === index}
                onChange={() => setSelectedOption(index)}
                className="size-4 accent-primary"
              />
              <Text className="flex-1">{option}</Text>
              <PollReferenceLink
                option={option}
                url={poll.optionUrls?.[index]}
              />
            </label>
          ))}
          <div className="mt-2 flex justify-end">
            <Button
              type="button"
              size="sm"
              disabled={selectedOption === null || submitVote.isPending}
              onClick={() => void handleSubmit()}
            >
              Submit Vote
            </Button>
          </div>
        </fieldset>
      )}

      {(showBallot === false || readOnly || votingDisabled) && (
        <div className="grid gap-3" aria-label="Poll results">
          {isClosed && (
            <Text variant="caption" color="muted">
              Closed poll
            </Text>
          )}
          {isExpired && isClosed === false && (
            <Text variant="caption" color="muted">
              Poll expiration reached
            </Text>
          )}
          {poll.options.map((option, index) => {
            const percentage =
              totalVotes === 0
                ? 0
                : Math.round((voteCounts[index] / totalVotes) * 100);
            const isUserSelection = existingVote === index;
            return (
              <div key={`${poll._id}-${index}`} className="grid gap-1.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    {isUserSelection && (
                      <Check
                        aria-label="Your vote"
                        size={16}
                        className="text-primary"
                      />
                    )}
                    <Text>{option}</Text>
                    {winnerIndexes.includes(index) && (
                      <Text
                        variant="caption"
                        color="primary"
                        className="rounded-full bg-primary-container px-2 py-1"
                      >
                        Winner
                      </Text>
                    )}
                  </div>
                  <Text variant="caption" color="muted">
                    {percentage}% ({voteCounts[index]})
                  </Text>
                </div>
                <div
                  role="progressbar"
                  aria-label={`${option}: ${percentage}%`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={percentage}
                  className="h-2 overflow-hidden rounded-full bg-surface-container"
                >
                  <div
                    className="h-full rounded-full bg-primary transition-[width] duration-300"
                    style={{ width: `${percentage}%` }}
                  />
                </div>
              </div>
            );
          })}
          <Text variant="caption" color="muted">
            {totalVotes} {totalVotes === 1 ? 'vote' : 'votes'}
          </Text>
          {readOnly === false &&
            votingDisabled === false &&
            existingVote !== undefined && (
              <div className="flex justify-end">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowBallot(true)}
                >
                  Change Vote
                </Button>
              </div>
            )}
        </div>
      )}

      {votingDisabled === false && (canClose || canEdit) && (
        <div className="mt-3 flex justify-end gap-2">
          {canClose && (
            <Button
              variant="outline"
              size="sm"
              disabled={closePoll.isPending}
              onClick={() => {
                closePoll.mutate(poll._id, {
                  onError: (error) =>
                    displayAlert({
                      message: getApiErrorMessage(
                        error,
                        'Could not close the poll.',
                      ),
                      tone: 'error',
                    }),
                  onSuccess: () =>
                    displayAlert({
                      message: 'Poll closed.',
                      tone: 'success',
                    }),
                });
              }}
            >
              Close Poll
            </Button>
          )}
          {canEdit && (
            <Button variant="ghost" size="sm" onClick={onEdit}>
              Edit
            </Button>
          )}
        </div>
      )}
    </div>
  );
};

export default PollBallot;
