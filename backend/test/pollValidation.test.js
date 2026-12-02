const assert = require('node:assert/strict');
const test = require('node:test');
const { validatePollDraft } = require('../controllers/pollController');

test('poll drafts trim valid text and preserve unique options', () => {
  assert.deepEqual(
    validatePollDraft({
      question: '  Where should we eat? ',
      options: ['  Cafe  ', 'Restaurant'],
    }),
    {
      question: 'Where should we eat?',
      options: ['Cafe', 'Restaurant'],
    },
  );
});

test('poll drafts reject empty, duplicate, oversized, and out-of-range values', () => {
  assert.equal(
    validatePollDraft({ question: ' ', options: ['A', 'B'] }).error,
    'Add a poll question no longer than 160 characters.',
  );
  assert.equal(
    validatePollDraft({ question: 'Question', options: ['Cafe', ' cafe '] }).error,
    'Poll options must be unique.',
  );
  assert.equal(
    validatePollDraft({ question: 'Question', options: ['A'] }).error,
    'A poll must have between two and six options.',
  );
  assert.equal(
    validatePollDraft({
      question: 'Question',
      options: ['A'.repeat(121), 'B'],
    }).error,
    'Every poll option must contain up to 120 characters of text.',
  );
});

test('poll drafts safely reject a missing request body', () => {
  assert.match(validatePollDraft(undefined).error, /poll question/);
});
