export interface PollDraftErrors {
  question?: string;
  options: (string | undefined)[];
  form?: string;
}

/**
 * Validates a poll draft and returns field-level errors.
 * @param question - Poll prompt entered by the user.
 * @param options - User-entered option values.
 * @returns Question, option, and form-level validation messages.
 */
export const getPollDraftErrors = (
  question: string,
  options: string[],
): PollDraftErrors => {
  const trimmedQuestion = question.trim();
  const trimmedOptions = options.map((option) => option.trim());
  const errors: PollDraftErrors = {
    options: options.map(() => undefined),
  };

  if (!trimmedQuestion) {
    errors.question = 'Add a poll question.';
  } else if (trimmedQuestion.length > 160) {
    errors.question = 'Keep the question to 160 characters or fewer.';
  }

  if (options.length > 6) {
    errors.form = 'A poll can have no more than six options.';
  }

  if (options.length < 2) {
    errors.form = 'Add at least two options.';
  }

  trimmedOptions.forEach((option, index) => {
    if (!option) {
      errors.options[index] = 'Add text for this option.';
    } else if (option.length > 120) {
      errors.options[index] = 'Keep each option to 120 characters or fewer.';
    }
  });

  const duplicateIndexes = new Set<number>();
  trimmedOptions.forEach((option, index) => {
    if (!option) return;
    trimmedOptions.forEach((other, otherIndex) => {
      if (
        index !== otherIndex &&
        option.toLowerCase() === other.toLowerCase()
      ) {
        duplicateIndexes.add(index);
        duplicateIndexes.add(otherIndex);
      }
    });
  });
  duplicateIndexes.forEach((index) => {
    errors.options[index] = 'Poll options must be unique.';
  });

  return errors;
};
