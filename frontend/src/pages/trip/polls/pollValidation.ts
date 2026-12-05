export interface PollDraftErrors {
  question?: string;
  options: (string | undefined)[];
  optionUrls: (string | undefined)[];
  form?: string;
}

/**
 * Finds the options tied for the highest vote count.
 * @param options - Poll option labels.
 * @param votes - User ballots associated with the poll.
 * @returns Zero-based indexes for every highest-voted option.
 */
export const getPollWinnerIndexes = (
  options: string[],
  votes: Array<{ optionIndex: number }> = [],
): number[] => {
  if (options.length === 0) return [];
  const counts = options.map(
    (_, index) => votes.filter((vote) => vote.optionIndex === index).length,
  );
  const highestCount = Math.max(...counts);
  if (highestCount === 0) return [];
  return counts.reduce<number[]>(
    (indexes, count, index) =>
      count === highestCount ? [...indexes, index] : indexes,
    [],
  );
};

/**
 * Formats an ISO timestamp for a native local-datetime input.
 * @param value - ISO timestamp or empty value.
 * @returns A `YYYY-MM-DDTHH:mm` string in the user's local timezone.
 */
export const formatPollExpirationInput = (value?: string): string => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const localDate = new Date(
    date.getTime() - date.getTimezoneOffset() * 60_000,
  );
  return localDate.toISOString().slice(0, 16);
};

/**
 * Validates an optional poll auto-close date.
 * @param value - Native datetime-local value.
 * @param now - Optional current time used for deterministic validation.
 * @returns An inline validation message or undefined when valid.
 */
export const getPollExpirationError = (
  value: string,
  now = Date.now(),
): string | undefined => {
  if (!value) return undefined;
  const timestamp = new Date(value).getTime();
  if (Number.isNaN(timestamp) || timestamp <= now) {
    return 'Choose a future date and time.';
  }
  return undefined;
};

/**
 * Validates and canonicalizes an optional public HTTP(S) reference URL.
 * @param value - User-entered reference link.
 * @returns The normalized URL or a validation error.
 */
export const normalizePollReferenceUrl = (
  value: string,
): { url?: string; error?: string } => {
  const trimmed = value.trim();
  if (!trimmed) return { url: '' };
  if (trimmed.length > 2048 || /\s/.test(trimmed)) {
    return { error: 'Enter a valid external http or https URL.' };
  }

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return { error: 'Enter a valid external http or https URL.' };
  }

  const labels = url.hostname.toLowerCase().split('.');
  const topLevelDomain = labels.at(-1) ?? '';
  const validDomainLabel = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
  const validTopLevelDomain = /^(?:[a-z]{2,}|xn--[a-z0-9-]{2,})$/;
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    url.username ||
    url.password ||
    labels.length < 2 ||
    labels.some((label) => !validDomainLabel.test(label)) ||
    !validTopLevelDomain.test(topLevelDomain)
  ) {
    return { error: 'Enter a valid external http or https URL.' };
  }

  return { url: url.toString() };
};

/**
 * Validates a poll draft and returns field-level errors.
 * @param question - Poll prompt entered by the user.
 * @param options - User-entered option values.
 * @returns Question, option, and form-level validation messages.
 */
export const getPollDraftErrors = (
  question: string,
  options: string[],
  optionUrls: string[] = [],
): PollDraftErrors => {
  const trimmedQuestion = question.trim();
  const trimmedOptions = options.map((option) => option.trim());
  const errors: PollDraftErrors = {
    options: options.map(() => undefined),
    optionUrls: options.map(
      (_, index) => normalizePollReferenceUrl(optionUrls[index] ?? '').error,
    ),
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
  } else if (optionUrls.length > options.length) {
    errors.form = 'Provide one reference-link field for each poll option.';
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
