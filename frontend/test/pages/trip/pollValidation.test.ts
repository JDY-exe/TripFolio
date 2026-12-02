import { describe, expect, it } from 'vitest';
import { getPollDraftErrors } from '../../../src/pages/trip/polls/pollValidation';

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
});
