import { describe, expect, it } from 'vitest';
import {
  getPollDraftErrors,
  getPollExpirationError,
  formatPollExpirationInput,
  getPollWinnerIndexes,
  normalizePollReferenceUrl,
} from '../../../src/pages/trip/polls/pollValidation';

describe('poll draft validation', () => {
  it('requires a question and two non-empty options', () => {
    const errors = getPollDraftErrors('  ', ['', '  ']);
    expect(errors.question).toBe('Add a poll question.');
    expect(errors.options).toEqual([
      'Add text for this option.',
      'Add text for this option.',
    ]);
  });

  it('flags duplicate options case-insensitively', () => {
    const errors = getPollDraftErrors('Where should we eat?', [
      'Cafe',
      ' cafe ',
    ]);
    expect(errors.options).toEqual([
      'Poll options must be unique.',
      'Poll options must be unique.',
    ]);
  });

  it('enforces prompt and option limits', () => {
    const errors = getPollDraftErrors('q'.repeat(161), [
      'a'.repeat(121),
      'Second option',
    ]);
    expect(errors.question).toBe(
      'Keep the question to 160 characters or fewer.',
    );
    expect(errors.options[0]).toBe(
      'Keep each option to 120 characters or fewer.',
    );
  });

  it('rejects malformed reference links inline', () => {
    const errors = getPollDraftErrors(
      'Where should we eat?',
      ['Cafe', 'Restaurant'],
      ['example.com', ''],
    );
    expect(errors.optionUrls[0]).toBe(
      'Enter a valid external http or https URL.',
    );
  });

  it('requires a future poll expiration and formats ISO timestamps', () => {
    expect(getPollExpirationError('', 1_700_000_000_000)).toBeUndefined();
    expect(getPollExpirationError('2024-01-01T12:00', 1_735_689_600_000)).toBe(
      'Choose a future date and time.',
    );
    expect(formatPollExpirationInput('invalid')).toBe('');
  });

  it('selects the highest-voted option and all tied winners', () => {
    expect(
      getPollWinnerIndexes(
        ['Museum', 'Hike'],
        [{ optionIndex: 0 }, { optionIndex: 0 }, { optionIndex: 1 }],
      ),
    ).toEqual([0]);
    expect(
      getPollWinnerIndexes(
        ['Museum', 'Hike'],
        [{ optionIndex: 0 }, { optionIndex: 1 }],
      ),
    ).toEqual([0, 1]);
    expect(getPollWinnerIndexes(['Museum', 'Hike'], [])).toEqual([]);
  });

  it('canonicalizes valid external links', () => {
    expect(normalizePollReferenceUrl(' https://www.yelp.com/search ')).toEqual({
      url: 'https://www.yelp.com/search',
    });
    expect(normalizePollReferenceUrl('javascript:alert(1)').error).toBe(
      'Enter a valid external http or https URL.',
    );
  });
});
