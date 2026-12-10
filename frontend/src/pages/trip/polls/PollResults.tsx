import { useAuth } from '../../../contexts/AuthContext';
import type { Poll } from '../../../queries/polls';
import PollOptionCard from './PollOptionCard';

/** Shows final results using the same event-style proposal cards as voting. @param props Resolved poll. @returns Photo cards with vote counts and the member's choice highlighted. */
const PollResults = ({ poll }: { poll: Poll }) => {
  const { user } = useAuth();
  const selected = poll.votes.find(
    (vote) => vote.userId === user?.id,
  )?.optionId;
  return (
    <div className="space-y-2 p-1" aria-label="Poll results">
      {poll.options.map((option) => (
        <PollOptionCard
          key={option._id}
          tripId={poll.tripId}
          pollId={poll._id}
          option={option}
          selected={selected === option._id}
          count={
            poll.votes.filter((vote) => vote.optionId === option._id).length
          }
          total={poll.votes.length}
          winner={poll.winningOptionId === option._id}
        />
      ))}
    </div>
  );
};
export default PollResults;
