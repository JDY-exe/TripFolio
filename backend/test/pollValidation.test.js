const assert = require('node:assert/strict');
const test = require('node:test');
const { validatePollDraft } = require('../controllers/pollController');
const { normalizePollReferenceUrl } = require('../utils/pollReferenceUrl');

test('poll drafts trim valid text and preserve unique options', () => {
  assert.deepEqual(
    validatePollDraft({
      question: '  Where should we eat? ',
      options: ['  Cafe  ', 'Restaurant'],
    }),
    {
      question: 'Where should we eat?',
      options: ['Cafe', 'Restaurant'],
      optionUrls: ['', ''],
      expiresAt: null,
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

test('poll drafts normalize valid reference links and preserve empty links', () => {
  const draft = validatePollDraft({
    question: 'Where should we eat?',
    options: ['Cafe', 'Restaurant'],
    optionUrls: [' https://www.yelp.com/search ', ''],
  });
  assert.deepEqual(draft, {
    question: 'Where should we eat?',
    options: ['Cafe', 'Restaurant'],
    optionUrls: ['https://www.yelp.com/search', ''],
    expiresAt: null,
  });
});

test('poll drafts accept future expirations and reject past expirations', () => {
  const draft = validatePollDraft({
    question: 'Question',
    options: ['A', 'B'],
    expiresAt: '2031-01-01T12:00:00.000Z',
  });
  assert.equal(draft.expiresAt.toISOString(), '2031-01-01T12:00:00.000Z');
  assert.equal(
    validatePollDraft({
      question: 'Question',
      options: ['A', 'B'],
      expiresAt: '2020-01-01T12:00:00.000Z',
    }).error,
    'Choose a future poll expiration date and time.',
  );
});

test('poll drafts reject malformed links and mismatched link arrays', () => {
  assert.equal(
    validatePollDraft({
      question: 'Question',
      options: ['A', 'B'],
      optionUrls: ['example.com', ''],
    }).error,
    'Enter a valid external http or https URL.',
  );
  assert.equal(
    validatePollDraft({
      question: 'Question',
      options: ['A', 'B'],
      optionUrls: ['https://example.com'],
    }).error,
    'Provide one reference-link field for each poll option.',
  );
});

test('reference URL helper rejects unsafe protocols and credentials', () => {
  assert.equal(normalizePollReferenceUrl('javascript:alert(1)').error,
    'Enter a valid external http or https URL.');
  assert.equal(normalizePollReferenceUrl('https://user@example.com').error,
    'Enter a valid external http or https URL.');
  assert.equal(normalizePollReferenceUrl('example.com').error,
    'Enter a valid external http or https URL.');
  assert.equal(normalizePollReferenceUrl('https://exa mple.com').error,
    'Enter a valid external http or https URL.');
  assert.equal(normalizePollReferenceUrl('https://-example.com').error,
    'Enter a valid external http or https URL.');
  assert.equal(normalizePollReferenceUrl('https://example.com').url,
    'https://example.com/');
  assert.deepEqual(normalizePollReferenceUrl(''), { url: '' });
});
