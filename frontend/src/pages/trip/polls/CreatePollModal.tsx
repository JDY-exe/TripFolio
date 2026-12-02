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
import { getPollDraftErrors, type PollDraftErrors } from './pollValidation';

export interface CreatePollInput {
  question: string;
  options: string[];
}

interface CreatePollModalProps {
  open: boolean;
  onClose: () => void;
  onCreate: (poll: CreatePollInput) => void;
  isSubmitting?: boolean;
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
}: CreatePollModalProps) => {
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState(['', '']);
  const [submitted, setSubmitted] = useState(false);

  /**
   * Resets the draft and closes the modal.
   * @returns Nothing; clears local draft state and invokes the close callback.
   */
  const handleClose = () => {
    setQuestion('');
    setOptions(['', '']);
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
  };

  /**
   * Validates and submits the poll draft.
   * @returns Nothing; reports validation errors or invokes the create callback.
   */
  const handleCreate = () => {
    setSubmitted(true);
    const trimmedQuestion = question.trim();
    const trimmedOptions = options.map((option) => option.trim());
    const errors = getPollDraftErrors(question, options);
    if (
      errors.question ||
      errors.form ||
      errors.options.some((optionError) => Boolean(optionError))
    )
      return;

    setSubmitted(false);
    setQuestion('');
    setOptions(['', '']);
    onCreate({
      question: trimmedQuestion,
      options: trimmedOptions,
    });
  };

  const errors: PollDraftErrors =
    submitted ||
    question.length > 0 ||
    options.some((option) => option.length > 0)
      ? getPollDraftErrors(question, options)
      : { options: options.map(() => undefined) };
  const hasErrors =
    Boolean(errors.question) ||
    Boolean(errors.form) ||
    errors.options.some((optionError) => Boolean(optionError));
  const publishDisabled = isSubmitting || hasErrors;

  return (
    <Modal
      open={open}
      title="Create poll"
      description="Ask trip members to choose between itinerary options."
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
          <Button disabled={publishDisabled} onClick={handleCreate}>
            {isSubmitting ? 'Creating...' : 'Create poll'}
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

        <div className="space-y-3">
          <Text as="p" variant="label" color="muted">
            Options
          </Text>
          {options.map((option, index) => (
            <div key={index} className="flex items-end gap-2">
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
              onClick={() => setOptions((current) => [...current, ''])}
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
