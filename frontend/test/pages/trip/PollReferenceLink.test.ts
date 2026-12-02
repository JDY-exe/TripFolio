import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import PollReferenceLink from '../../../src/pages/trip/polls/PollReferenceLink';

describe('PollReferenceLink', () => {
  it('renders valid HTTP and HTTPS links safely in a new tab', () => {
    const markup = renderToStaticMarkup(
      createElement(PollReferenceLink, {
        option: 'Museum',
        url: 'https://www.tripadvisor.com/Attraction',
      }),
    );
    expect(markup).toContain('target="_blank"');
    expect(markup).toContain('rel="noopener noreferrer"');
    expect(markup).toContain('data-cy="poll-option-reference"');
    expect(markup).toContain('https://www.tripadvisor.com/Attraction');
  });

  it('renders nothing for missing or unsafe URLs', () => {
    expect(
      renderToStaticMarkup(
        createElement(PollReferenceLink, {
          option: 'Museum',
          url: '',
        }),
      ),
    ).toBe('');
    expect(
      renderToStaticMarkup(
        createElement(PollReferenceLink, {
          option: 'Museum',
          url: 'javascript:alert(1)',
        }),
      ),
    ).toBe('');
  });

  it('does not render malformed domains or credential-bearing URLs', () => {
    expect(
      renderToStaticMarkup(
        createElement(PollReferenceLink, {
          option: 'Museum',
          url: 'example.com',
        }),
      ),
    ).toBe('');
    expect(
      renderToStaticMarkup(
        createElement(PollReferenceLink, {
          option: 'Museum',
          url: 'https://user@example.com',
        }),
      ),
    ).toBe('');
  });
});
