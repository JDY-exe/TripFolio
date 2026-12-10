import { getPollSchedule, pollDeadlineOptions } from './pollSchedule';
import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import {
  Button,
  IconButton,
  Modal,
  Stepper,
  Text,
  TextArea,
  TextField,
} from '../../../components/common';
import PlaceField from '../../../components/PlaceField';
import type {
  CreatePollInput,
  Poll,
  PollDeadlinePreset,
} from '../../../queries/polls';
import {
  formatPollExpirationInput,
  formatPollSlot,
  getPollDraftErrors,
} from './pollValidation';
import { getApiErrorMessage } from '../../../utils/api';

interface CreatePollModalProps {
  open: boolean;
  onClose: () => void;
  onCreate: (input: CreatePollInput) => Promise<unknown>;
  date: string;
  startDate: string;
  endDate: string;
  initialPoll?: Poll;
}
/** Creates an empty event proposal. @returns A draft with a default Activity category. */
const blankOption = (): CreatePollInput['options'][number] => ({
  title: '',
  address: '',
  placeId: null,
  eventType: 'activity',
  notes: '',
  referenceUrl: '',
});
const rule = 'The winning option will be added to this day automatically.';

/** Guides an editor through a shared slot, complete proposals, and a review before publishing. @param props Controlled dialog, trip bounds, and async save callback. @returns Accessible three-step event poll form. */
const CreatePollModal = ({
  open,
  onClose,
  onCreate,
  date,
  startDate,
  endDate,
  initialPoll,
}: CreatePollModalProps) => {
  const [step, setStep] = useState(0);
  const [now, setNow] = useState(Date.now);
  const [question, setQuestion] = useState(initialPoll?.question ?? '');
  const [start, setStart] = useState(
    initialPoll?.startTime.slice(11, 16) ?? '09:00',
  );
  const [end, setEnd] = useState(initialPoll?.endTime.slice(11, 16) ?? '10:00');
  const [deadlinePreset, setDeadlinePreset] = useState<PollDeadlinePreset>(
    initialPoll?.deadlinePreset ?? (initialPoll ? 'custom' : '24hr'),
  );
  const [deadline, setDeadline] = useState(
    formatPollExpirationInput(initialPoll?.expiresAt),
  );
  const [options, setOptions] = useState<CreatePollInput['options']>(
    initialPoll?.options ?? [blankOption(), blankOption()],
  );
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const textErrors = getPollDraftErrors(
    question,
    options.map((option) => option.title),
    options.map((option) => option.referenceUrl),
  );
  const schedule = getPollSchedule(
    date,
    start,
    end,
    deadlinePreset,
    deadline,
    startDate,
    endDate,
    now,
  );
  const {
    startTime: startISO,
    endTime: endISO,
    timeError,
    deadlineError,
  } = schedule;
  const optionErrors = options.map((option) =>
    !option.address.trim() ? 'Add an address for this option.' : '',
  );
  const invalidOptions = Boolean(
    textErrors.form ||
    textErrors.options.some(Boolean) ||
    textErrors.optionUrls.some(Boolean) ||
    optionErrors.some(Boolean),
  );

  /** Updates one proposal while retaining the other draft values. @param index Proposal position. @param patch Changed fields. @returns Nothing. */
  const updateOption = (
    index: number,
    patch: Partial<CreatePollInput['options'][number]>,
  ) => {
    setOptions((current) =>
      current.map((option, position) =>
        position === index ? { ...option, ...patch } : option,
      ),
    );
  };
  /** Validates the current step before advancing. @returns Nothing. */
  const next = () => {
    setNow(Date.now());
    setSubmitted(true);
    if (
      (step === 0 &&
        (textErrors.question ||
          timeError ||
          deadlineError ||
          Boolean(
            getPollSchedule(
              date,
              start,
              end,
              deadlinePreset,
              deadline,
              startDate,
              endDate,
              Date.now(),
            ).deadlineError,
          ))) ||
      (step === 1 && invalidOptions)
    )
      return;
    setSubmitted(false);
    setStep((current) => current + 1);
  };
  /** Publishes a freshly validated draft and preserves inputs when saving fails. @returns Nothing; starts the async save and updates its feedback. */
  const save = () => {
    if (saving) return;
    const submittedAt = Date.now();
    const fresh = getPollSchedule(
      date,
      start,
      end,
      deadlinePreset,
      deadline,
      startDate,
      endDate,
      submittedAt,
    );
    setNow(submittedAt);
    setSubmitted(true);
    if (textErrors.question || fresh.timeError || fresh.deadlineError) {
      setStep(0);
      return;
    }
    if (invalidOptions) {
      setStep(1);
      return;
    }
    setSaving(true);
    setSaveError('');
    void onCreate({
      question: question.trim(),
      startTime: fresh.startTime,
      endTime: fresh.endTime,
      expiresAt: fresh.expiresAt,
      deadlinePreset,
      options,
    })
      .then(onClose)
      .catch((error) =>
        setSaveError(
          getApiErrorMessage(
            error,
            'Could not publish the poll. Your draft is still here.',
          ),
        ),
      )
      .finally(() => setSaving(false));
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={initialPoll ? 'Edit itinerary poll' : 'Let the group decide'}
      description="Choose the time once. The winning place will become your event."
      dismissDisabled={saving}
      panelClassName="max-w-2xl"
      contentClassName="max-h-[65dvh] overflow-y-auto p-1"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          {step > 0 && (
            <Button
              variant="ghost"
              onClick={() => {
                setSubmitted(false);
                setStep((current) => current - 1);
              }}
              disabled={saving}
            >
              Back
            </Button>
          )}
          {step < 2 && (
            <Button data-cy="poll-next" onClick={next}>
              Continue
            </Button>
          )}
          {step === 2 && (
            <Button data-cy="poll-publish" onClick={save} disabled={saving}>
              {saving ? 'Saving…' : initialPoll ? 'Save poll' : 'Publish poll'}
            </Button>
          )}
        </>
      }
    >
      <Stepper
        steps={[{ label: 'Time' }, { label: 'Options' }, { label: 'Review' }]}
        currentStep={step}
        label="Create poll progress"
      />
      <div className="mt-6 space-y-5">
        {step === 0 && (
          <>
            <TextField
              data-cy="poll-question"
              id="poll-question"
              label="What are we deciding?"
              value={question}
              maxLength={160}
              onChange={(event) => setQuestion(event.target.value)}
              error={submitted ? textErrors.question : undefined}
            />
            <Text variant="label">
              {new Date(`${date}T00:00:00Z`).toLocaleDateString(undefined, {
                timeZone: 'UTC',
                weekday: 'long',
                month: 'long',
                day: 'numeric',
              })}
            </Text>
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                data-cy="poll-start"
                id="poll-start"
                label="Event starts"
                type="time"
                value={start}
                onChange={(event) => setStart(event.target.value)}
              />
              <TextField
                data-cy="poll-end"
                id="poll-end"
                label="Event ends"
                type="time"
                value={end}
                onChange={(event) => setEnd(event.target.value)}
                hint={
                  schedule.overnight ? 'Ends the following day.' : undefined
                }
              />
            </div>
            {submitted && Boolean(timeError) && (
              <Text color="error" role="alert">
                {timeError}
              </Text>
            )}
            <TextField
              as="select"
              data-cy="poll-deadline-preset"
              id="poll-deadline-preset"
              label="Voting deadline"
              value={deadlinePreset}
              onChange={(event) =>
                setDeadlinePreset(event.target.value as PollDeadlinePreset)
              }
              error={
                submitted && deadlinePreset !== 'custom'
                  ? deadlineError
                  : undefined
              }
              hint="The winner is added to this day when voting ends."
            >
              {pollDeadlineOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </TextField>
            {deadlinePreset === 'custom' && (
              <TextField
                data-cy="poll-deadline"
                id="poll-deadline"
                label="Custom deadline"
                type="datetime-local"
                value={deadline}
                onChange={(event) => setDeadline(event.target.value)}
                hint="Shown in your device’s local time."
                error={submitted ? deadlineError : undefined}
              />
            )}
          </>
        )}
        {step === 1 && (
          <>
            <Text color="muted">
              Add two to six places. Each option needs the details your
              itinerary will use.
            </Text>
            {options.map((option, index) => (
              <section
                key={index}
                className="space-y-4 border-b border-outline-variant/40 pb-6 last:border-0"
                aria-label={`Option ${index + 1}`}
              >
                <div className="flex items-center justify-between">
                  <Text as="h3" variant="title">
                    Option {index + 1}
                  </Text>
                  <IconButton
                    label={`Remove option ${index + 1}`}
                    icon={<Trash2 size={18} />}
                    disabled={options.length <= 2}
                    onClick={() =>
                      setOptions((current) =>
                        current.filter((_, position) => position !== index),
                      )
                    }
                  />
                </div>
                <TextField
                  data-cy={`poll-title-${index}`}
                  id={`poll-title-${index}`}
                  label="Event title"
                  value={option.title}
                  maxLength={120}
                  onChange={(event) =>
                    updateOption(index, { title: event.target.value })
                  }
                  error={submitted ? textErrors.options[index] : undefined}
                />
                <PlaceField
                  id={`poll-address-${index}`}
                  label="Address"
                  value={option.address}
                  placeId={option.placeId ?? null}
                  onChange={(address, placeId, restaurant, name) =>
                    updateOption(index, {
                      address,
                      placeId,
                      eventType: restaurant ? 'restaurant' : 'activity',
                      ...(!option.title && name ? { title: name } : {}),
                    })
                  }
                />
                {submitted && Boolean(optionErrors[index]) && (
                  <Text color="error" role="alert">
                    {optionErrors[index]}
                  </Text>
                )}
                <details
                  open={submitted && Boolean(textErrors.optionUrls[index])}
                >
                  <summary className="cursor-pointer text-sm font-medium text-primary">
                    Add notes or a reference link
                  </summary>
                  <div className="mt-4 space-y-4">
                    <Text
                      as="label"
                      htmlFor={`poll-notes-${index}`}
                      variant="label"
                    >
                      Notes (optional)
                    </Text>
                    <TextArea
                      id={`poll-notes-${index}`}
                      value={option.notes}
                      maxLength={5000}
                      onChange={(event) =>
                        updateOption(index, { notes: event.target.value })
                      }
                    />
                    <TextField
                      id={`poll-link-${index}`}
                      label="Reference link (optional)"
                      value={option.referenceUrl}
                      onChange={(event) =>
                        updateOption(index, {
                          referenceUrl: event.target.value,
                        })
                      }
                      error={
                        submitted ? textErrors.optionUrls[index] : undefined
                      }
                    />
                  </div>
                </details>
              </section>
            ))}
            <Button
              variant="outline"
              leadingIcon={<Plus size={18} />}
              disabled={options.length >= 6}
              onClick={() =>
                setOptions((current) => [...current, blankOption()])
              }
            >
              Add option
            </Button>
            {submitted && textErrors.form && (
              <Text color="error" role="alert">
                {textErrors.form}
              </Text>
            )}
          </>
        )}
        {step === 2 && (
          <>
            <Text as="h3" variant="title">
              {question}
            </Text>
            <Text>
              {formatPollSlot(startISO)} – {formatPollSlot(endISO)}
            </Text>
            <Text color="muted">
              Voting ends {new Date(schedule.expiresAt).toLocaleString()}
            </Text>
            <ol className="list-decimal space-y-4 pl-5">
              {options.map((option, index) => (
                <li key={index} className="break-words">
                  <Text variant="label">{option.title}</Text>
                  {option.notes && (
                    <Text className="mt-1 whitespace-pre-wrap">
                      {option.notes}
                    </Text>
                  )}
                  {option.referenceUrl && (
                    <Text className="mt-1 break-all" color="muted">
                      {option.referenceUrl}
                    </Text>
                  )}
                </li>
              ))}
            </ol>
            <Text className="rounded-xl bg-primary-container p-4 text-on-primary-container">
              {rule}
            </Text>
          </>
        )}
        {saveError && (
          <Text color="error" role="alert">
            {saveError}
          </Text>
        )}
      </div>
    </Modal>
  );
};
export default CreatePollModal;
