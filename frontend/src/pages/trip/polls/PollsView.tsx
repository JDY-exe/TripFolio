import { useState } from 'react';
import { useParams } from 'react-router';
import { Pencil, Plus } from 'lucide-react';
import {
  Button,
  LoadingIndicator,
  Text,
  displayAlert,
} from '../../../components/common';
import ErrorDisplay from '../../../components/common/ErrorDisplay/ErrorDisplay';
import { useAuth } from '../../../contexts/AuthContext';
import {
  useCreatePoll,
  usePolls,
  useUpdatePoll,
  type CreatePollInput,
  type Poll,
} from '../../../queries/polls';
import { getApiErrorMessage } from '../../../utils/api';
import CreatePollModal from './CreatePollModal';
import PollReferenceLink from './PollReferenceLink';

/**
 * Displays active trip polls and lets editable members publish new questions.
 * @param props - Whether the selected trip is read-only.
 * @returns The poll feed, loading/error/empty states, and create dialog.
 */
const PollsView = ({ readOnly = false }: { readOnly?: boolean }) => {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [pollToEdit, setPollToEdit] = useState<Poll | null>(null);
  const { data: polls = [], isPending, isError, refetch } = usePolls(id);
  const createPoll = useCreatePoll(id ?? '');
  const updatePoll = useUpdatePoll(id ?? '');

  /**
   * Creates a poll and closes the modal after the API confirms it.
   * @param draft - Validated poll question and options.
   * @returns A promise that settles after creation or an API error.
   */
  const handleCreate = async (draft: CreatePollInput) => {
    if (!id) return;
    try {
      await createPoll.mutateAsync(draft);
      setCreateModalOpen(false);
      displayAlert({ message: 'Poll published.', tone: 'success' });
    } catch (error) {
      displayAlert({
        message: getApiErrorMessage(error, 'Could not publish the poll.'),
        tone: 'error',
      });
    }
  };

  /**
   * Saves changes to an existing active poll.
   * @param draft - Validated question, options, and reference links.
   * @returns A promise that settles after saving or an API error.
   */
  const handleEdit = async (draft: CreatePollInput) => {
    if (!id || !pollToEdit) return;
    try {
      await updatePoll.mutateAsync({ pollId: pollToEdit._id, input: draft });
      setPollToEdit(null);
      displayAlert({ message: 'Poll updated.', tone: 'success' });
    } catch (error) {
      displayAlert({
        message: getApiErrorMessage(error, 'Could not update the poll.'),
        tone: 'error',
      });
    }
  };

  if (!id) {
    return (
      <div className="col-span-full">
        <ErrorDisplay message="Trip not found." />
      </div>
    );
  }

  return (
    <>
      <section
        aria-labelledby="polls-heading"
        className="col-span-full min-w-0 text-on-surface"
      >
        <header className="mb-6 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
          <Text
            as="h2"
            data-cy="trip-section-polls"
            id="polls-heading"
            variant="display"
          >
            Polls
          </Text>
          {readOnly === false && (
            <Button
              data-cy="new-poll"
              leadingIcon={<Plus aria-hidden size={18} />}
              onClick={() => setCreateModalOpen(true)}
            >
              New Poll
            </Button>
          )}
        </header>

        {isPending && (
          <div className="flex justify-center rounded-panel bg-surface-container-low p-8">
            <LoadingIndicator size={40} label="Loading polls" />
          </div>
        )}

        {isError && (
          <div
            role="alert"
            className="flex flex-col items-center gap-4 rounded-panel bg-surface-container-low p-8 text-center"
          >
            <ErrorDisplay message="Could not load polls." />
            <Button size="sm" onClick={() => void refetch()}>
              Retry
            </Button>
          </div>
        )}

        {isPending === false && isError === false && polls.length === 0 && (
          <div className="rounded-panel bg-surface-container-low p-8 text-center">
            <Text variant="title">No polls yet</Text>
            <Text color="muted" className="mt-2">
              {readOnly
                ? 'There are no active polls to show.'
                : 'Create a poll to help your trip group choose what to do.'}
            </Text>
          </div>
        )}

        {isPending === false && isError === false && polls.length > 0 && (
          <ul className="grid gap-4">
            {polls.map((poll) => (
              <li
                key={poll._id}
                data-cy="poll-card"
                className="rounded-panel bg-surface-container-low p-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <Text as="h3" variant="title">
                    {poll.question}
                  </Text>
                  {readOnly === false &&
                    String(poll.createdBy) === user?.id && (
                      <Button
                        variant="ghost"
                        size="sm"
                        leadingIcon={<Pencil aria-hidden size={16} />}
                        onClick={() => setPollToEdit(poll)}
                        data-cy={`edit-poll-${poll._id}`}
                      >
                        Edit
                      </Button>
                    )}
                </div>
                <ul className="mt-4 grid gap-2">
                  {poll.options.map((option, index) => (
                    <li
                      key={`${poll._id}-${index}`}
                      className="rounded-xl bg-surface-container px-4 py-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <Text>{option}</Text>
                        <PollReferenceLink
                          option={option}
                          url={poll.optionUrls?.[index]}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </section>

      {readOnly === false && (
        <CreatePollModal
          key="create-poll"
          open={createModalOpen}
          onClose={() => setCreateModalOpen(false)}
          onCreate={handleCreate}
          isSubmitting={createPoll.isPending}
        />
      )}
      {readOnly === false && pollToEdit && (
        <CreatePollModal
          key={`edit-poll-${pollToEdit._id}`}
          open
          initialPoll={{
            question: pollToEdit.question,
            options: pollToEdit.options,
            optionUrls: pollToEdit.options.map(
              (_, index) => pollToEdit.optionUrls?.[index] ?? '',
            ),
          }}
          onClose={() => setPollToEdit(null)}
          onCreate={handleEdit}
          isSubmitting={updatePoll.isPending}
        />
      )}
    </>
  );
};

export default PollsView;
