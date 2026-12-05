import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import {
  Button,
  IconButton,
  Modal,
  Text,
  TextArea,
  TextField,
} from '../../../components/common';
import {
  getPollDraftErrors,
  getPollExpirationError,
  normalizePollReferenceUrl,
  type PollDraftErrors,
} from './pollValidation';

export interface CreatePollInput {
  question: string;
  options: string[];
  optionUrls?: string[];
  expiresAt?: string;
}

interface CreatePollModalProps {
  open: boolean;
  onClose: () => void;
  onCreate: (poll: CreatePollInput) => void;
  isSubmitting?: boolean;
  initialPoll?: CreatePollInput | null;
}

/**
 * Creates a poll draft with a question and between two and six unique options.
 * @param props - Controlled modal state and callbacks for closing or submitting.
 * @returns An accessible create-poll modal.
 */
const CreatePollModal = ({
  open,
  onClose,
  onCreate,
  isSubmitting = false,
  initialPoll = null,
}: CreatePollModalProps) => {
  const [question, setQuestion] = useState(initialPoll?.question ?? '');
  const [options, setOptions] = useState(initialPoll?.options ?? ['', '']);
  const [optionUrls, setOptionUrls] = useState(
    initialPoll?.optionUrls ?? ['', ''],
  );
  const [expiresAt, setExpiresAt] = useState(initialPoll?.expiresAt ?? '');
  const [submitted, setSubmitted] = useState(false);

  /**
   * Resets the draft and closes the modal.
   * @returns Nothing; clears local draft state and invokes the close callback.
   */
  const handleClose = () => {
    setQuestion('');
    setOptions(['', '']);
    setOptionUrls(['', '']);
    setExpiresAt('');
    setSubmitted(false);
    onClose();
  };

  /**
   * Updates one poll option while preserving the rest of the draft.
   * @param index - Index of the option to update.
   * @param value - Replacement option text.
   * @returns Nothing; updates local draft state.
   */
  const updateOption = (index: number, value: string) => {
    setOptions((current) =>
      current.map((option, optionIndex) =>
        optionIndex === index ? value : option,
      ),
    );
  };

  /**
   * Removes an option when at least two options remain.
   * @param index - Index of the option to remove.
   * @returns Nothing; updates local draft state.
   */
  const removeOption = (index: number) => {
    if (options.length <= 2) return;
    setOptions((current) =>
      current.filter((_, optionIndex) => optionIndex !== index),
    );
    setOptionUrls((current) =>
      current.filter((_, urlIndex) => urlIndex !== index),
    );
  };

  /**
   * Updates one optional reference link while preserving the other links.
   * @param index - Index of the option whose link should change.
   * @param value - Replacement reference URL.
   * @returns Nothing; updates local draft state.
   */
  const updateOptionUrl = (index: number, value: string) => {
    setSubmitted(true);
    setOptionUrls((current) =>
      current.map((url, urlIndex) => (urlIndex === index ? value : url)),
    );
  };

  /**
   * Validates and submits the poll draft.
   * @returns Nothing; reports validation errors or invokes the create callback.
   */
  const handleCreate = () => {
    setSubmitted(true);
    const trimmedQuestion = question.trim();
    const trimmedOptions = options.map((option) => option.trim());
    const errors = getPollDraftErrors(question, options, optionUrls);
    const expirationError = getPollExpirationError(expiresAt);
    if (
      errors.question ||
      errors.form ||
      expirationError ||
      errors.options.some((optionError) => Boolean(optionError)) ||
      errors.optionUrls.some((optionUrlError) => Boolean(optionUrlError))
    )
      return;

    setSubmitted(false);
    setQuestion('');
    setOptions(['', '']);
    setOptionUrls(['', '']);
    setExpiresAt('');
    onCreate({
      question: trimmedQuestion,
      options: trimmedOptions,
      optionUrls: optionUrls.map(
        (url) => normalizePollReferenceUrl(url).url ?? '',
      ),
      expiresAt: expiresAt || undefined,
    });
  };

  const errors: PollDraftErrors =
    submitted ||
    question.length > 0 ||
    options.some((option) => option.length > 0)
      ? getPollDraftErrors(question, options, optionUrls)
      : {
          options: options.map(() => undefined),
          optionUrls: optionUrls.map(() => undefined),
        };
  const hasErrors =
    Boolean(errors.question) ||
    Boolean(errors.form) ||
    errors.options.some((optionError) => Boolean(optionError)) ||
    errors.optionUrls.some((optionUrlError) => Boolean(optionUrlError));
  const publishDisabled = isSubmitting || hasErrors;
  const expirationError = getPollExpirationError(expiresAt);
  const submitDisabled = publishDisabled || Boolean(expirationError);

  return (
    <Modal
      open={open}
      title={initialPoll ? 'Edit poll' : 'Create poll'}
      description={
        initialPoll
          ? 'Update the choices and reference links for this poll.'
          : 'Ask trip members to choose between itinerary options.'
      }
      onClose={handleClose}
      dismissDisabled={isSubmitting}
      panelClassName="max-w-lg"
      footer={(requestClose) => (
        <>
          <Button
            variant="secondary"
            disabled={isSubmitting}
            onClick={requestClose}
          >
            Cancel
          </Button>
          <Button disabled={submitDisabled} onClick={handleCreate}>
            {isSubmitting
              ? initialPoll
                ? 'Saving...'
                : 'Creating...'
              : initialPoll
                ? 'Save changes'
                : 'Create poll'}
          </Button>
        </>
      )}
    >
      <div className="space-y-5">
        <div className="grid gap-2">
          <Text
            as="label"
            htmlFor="poll-question"
            variant="label"
            color="muted"
          >
            Question
          </Text>
          <TextArea
            id="poll-question"
            value={question}
            maxLength={160}
            placeholder="Which activity should we choose?"
            onChange={(event) => setQuestion(event.target.value)}
            aria-invalid={submitted && errors.question ? true : undefined}
          />
          {submitted && errors.question && (
            <Text role="alert" variant="caption" color="error">
              {errors.question}
            </Text>
          )}
        </div>

        <TextField
          id="poll-expiration"
          label="Auto-close at"
          type="datetime-local"
          value={expiresAt}
          min={new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
            .toISOString()
            .slice(0, 16)}
          onChange={(event) => setExpiresAt(event.target.value)}
          error={expirationError}
          hint="Optional. The poll closes automatically at this date and time."
        />

        <div className="space-y-3">
          <Text as="p" variant="label" color="muted">
            Options
          </Text>
          {options.map((option, index) => (
            <div
              key={index}
              className="grid items-end gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]"
            >
              <TextField
                id={`poll-option-${index}`}
                label={`Option ${index + 1}`}
                value={option}
                maxLength={120}
                placeholder={
                  index === 0 ? 'Morning activity' : 'Afternoon activity'
                }
                onChange={(event) => updateOption(index, event.target.value)}
                error={submitted ? errors.options[index] : undefined}
              />
              <TextField
                id={`poll-option-url-${index}`}
                label={`Reference Link for option ${index + 1}`}
                type="url"
                value={optionUrls[index]}
                maxLength={2048}
                placeholder="https://..."
                onChange={(event) => updateOptionUrl(index, event.target.value)}
                error={submitted ? errors.optionUrls[index] : undefined}
              />
              <IconButton
                label={`Remove option ${index + 1}`}
                icon={<Trash2 />}
                variant="dangerGhost"
                disabled={options.length <= 2 || isSubmitting}
                onClick={() => removeOption(index)}
              />
            </div>
          ))}
          {options.length < 6 && (
            <Button
              variant="outline"
              size="sm"
              leadingIcon={<Plus />}
              disabled={isSubmitting}
              onClick={() => {
                setOptions((current) => [...current, '']);
                setOptionUrls((current) => [...current, '']);
              }}
            >
              Add option
            </Button>
          )}
        </div>

        {errors.form && submitted && (
          <Text role="alert" variant="caption" color="error">
            {errors.form}
          </Text>
        )}
      </div>
    </Modal>
  );
};

export default CreatePollModal;
