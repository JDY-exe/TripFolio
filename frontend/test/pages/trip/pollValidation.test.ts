import fixture from '../../../cypress/fixtures/polls.json';
import type { Poll } from '../../../src/queries/polls';
import { describe, expect, it } from 'vitest';
import {
  getPollDraftErrors,
  formatPollExpirationInput,
  getWinningProposal,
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

  it('formats expiration values and resolves ties using proposal order', () => {
    expect(formatPollExpirationInput('invalid')).toBe('');
    const poll = fixture as Poll;
    expect(getWinningProposal(poll)._id).toBe(poll.options[0]._id);
    expect(
      getWinningProposal({
        ...poll,
        votes: [{ userId: 'a', optionId: poll.options[1]._id }],
      })._id,
    ).toBe(poll.options[1]._id);
    expect(
      getWinningProposal({
        ...poll,
        votes: [
          { userId: 'a', optionId: poll.options[1]._id },
          { userId: 'b', optionId: poll.options[0]._id },
        ],
      })._id,
    ).toBe(poll.options[0]._id);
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
