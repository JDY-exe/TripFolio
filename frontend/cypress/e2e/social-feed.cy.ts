import { socialFeedFixture } from '../fixtures/social-feed';
import { visitAsUser } from '../support/auth';

/**
 * Intercepts baseline Global Feed APIs (onboarding, admin status, and feed pages)
 * and navigates to `/social` as an authenticated user.
 *
 * @param options - Optional overrides for admin status and initial feed items.
 * @returns Nothing; Cypress commands are queued to load `/social`.
 */
const openSocialFeed = (options?: {
  isAdmin?: boolean;
  items?: typeof socialFeedFixture.items;
}) => {
  const isAdmin = options?.isAdmin ?? false;
  const items = options?.items ?? socialFeedFixture.items;

  cy.intercept('GET', '**/users/onboarding', {
    body: { status: socialFeedFixture.onboardingCompleteMask },
  }).as('onboarding');
  cy.intercept('GET', '**/admin/status', { body: { isAdmin } }).as(
    'adminStatus',
  );
  cy.intercept('GET', '**/api/itineraries/feed*', (req) => {
    const url = new URL(req.url);
    const scope = url.searchParams.get('scope') ?? 'all';
    const location = (url.searchParams.get('location') ?? '').toLowerCase();

    const filtered = items.filter((item) => {
      if (scope === 'friends' && !item.isFriend) return false;
      if (location && !(item.location ?? '').toLowerCase().includes(location)) {
        return false;
      }
      return true;
    });

    req.reply({
      body: { items: filtered, nextPage: null },
    });
  }).as('feedRequest');

  visitAsUser('/social');
  cy.wait('@feedRequest');
};

describe('global social feed', () => {
  it('renders rich social cards with destination, telemetry, and clean subtitle filtering', () => {
    openSocialFeed();

    cy.get('[data-cy="feed-card-trip-kyoto-001"]').within(() => {
      cy.get('[data-cy="feed-card-author"]').should(
        'contain.text',
        'maya_chen',
      );
      cy.get('[data-cy="feed-card-friend-badge"]').should('be.visible');
      cy.get('[data-cy="feed-card-location"]').should(
        'contain.text',
        'Kyoto, Japan',
      );
      cy.get('[data-cy="feed-card-archived"]').should(
        'contain.text',
        'Completed',
      );
      cy.get('[data-cy="feed-card-title"]').should(
        'contain.text',
        'Autumn in Kansai',
      );
      cy.get('[data-cy="feed-card-subtitle"]').should(
        'contain.text',
        'Temples, Tea & Backstreets',
      );
      cy.get('[data-cy="feed-card-event-count"]').should(
        'contain.text',
        '14 stops',
      );
      cy.get('[data-cy="feed-card-traveler-count"]').should(
        'contain.text',
        '3 travelers',
      );
      cy.get('[data-cy="feed-vote-count-trip-kyoto-001"]').should(
        'have.text',
        '42',
      );
    });

    cy.get('[data-cy="feed-card-trip-lisbon-002"]').within(() => {
      cy.get('[data-cy="feed-card-subtitle"]').should('not.exist');
      cy.get('[data-cy="feed-card-archived"]').should('not.exist');
    });
  });

  it('filters by audience scope, deterministic sort, and location search', () => {
    openSocialFeed();

    cy.get('[data-cy="feed-scope-friends"]').click();
    cy.wait('@feedRequest')
      .its('request.url')
      .should('include', 'scope=friends');
    cy.get('[data-cy="feed-card-trip-kyoto-001"]').should('exist');
    cy.get('[data-cy="feed-card-trip-lisbon-002"]').should('not.exist');

    cy.get('[data-cy="feed-sort-recent"]').click();
    cy.wait('@feedRequest').its('request.url').should('include', 'sort=recent');

    cy.get('[data-cy="feed-scope-all"]').click();
    cy.wait('@feedRequest');

    cy.get('[data-cy="feed-location-search"]').type('Lisbon');
    cy.get('[data-cy="feed-location-submit"]').click();
    cy.wait('@feedRequest')
      .its('request.url')
      .should('include', 'location=Lisbon');
    cy.get('[data-cy="feed-card-trip-lisbon-002"]').should('exist');
    cy.get('[data-cy="feed-card-trip-kyoto-001"]').should('not.exist');

    cy.get('[data-cy="feed-location-clear-input"]').click();
    cy.wait('@feedRequest');
    cy.get('[data-cy="feed-location-search"]').should('have.value', '');
    cy.get('[data-cy="feed-card-trip-kyoto-001"]').should('exist');
  });

  it('updates votes optimistically and rolls back with a toast on failure', () => {
    openSocialFeed();

    cy.intercept('PATCH', '**/trip/votes', {
      body: {
        trip: { votes: 43 },
        hasUpvoted: true,
        hasDownvoted: false,
      },
    }).as('upvoteTrip');

    cy.get('[data-cy="feed-upvote-trip-kyoto-001"]').click();
    cy.get('[data-cy="feed-vote-count-trip-kyoto-001"]').should(
      'have.text',
      '43',
    );
    cy.wait('@upvoteTrip')
      .its('request.body')
      .should('deep.equal', { tripId: 'trip-kyoto-001', isUpvote: true });

    cy.intercept('PATCH', '**/trip/votes', {
      statusCode: 500,
      body: { message: 'Vote server error' },
    }).as('downvoteFail');

    cy.get('[data-cy="feed-downvote-trip-kyoto-001"]').click();
    cy.wait('@downvoteFail');
    cy.get('[data-cy="feed-vote-count-trip-kyoto-001"]').should(
      'have.text',
      '43',
    );
    cy.get('[data-cy="toast"]').should('contain.text', 'Vote server error');
  });

  it('lets admins hide a trip from the overflow menu after confirmation', () => {
    openSocialFeed({ isAdmin: true });
    cy.wait('@adminStatus');

    cy.intercept('PATCH', '**/admin/trips/trip-lisbon-002/make-private', {
      body: {
        message: 'Trip hidden',
        trip: {
          _id: 'trip-lisbon-002',
          name: 'Lisbon Coast Loop',
          isPublic: false,
        },
      },
    }).as('hideTrip');

    cy.get('[data-cy="feed-card-menu-trip-lisbon-002"]').click();
    cy.get('[data-cy="feed-menu-hide-trip-lisbon-002"]').click();
    cy.get('[data-cy="hide-public-trip-dialog"]').should('be.visible');
    cy.get('[data-cy="confirm-hide-public-trip"]').click();

    cy.wait('@hideTrip');
    cy.get('[data-cy="feed-card-trip-lisbon-002"]').should('not.exist');
    cy.get('[data-cy="toast"]').should('contain.text', 'Lisbon Coast Loop');
  });

  it('shows the simple empty state when friends or location filter has no matches', () => {
    openSocialFeed({ items: [socialFeedFixture.items[1]] });

    cy.get('[data-cy="feed-scope-friends"]').click();
    cy.wait('@feedRequest');
    cy.get('[data-cy="feed-empty-state"]').should(
      'contain.text',
      'No itineraries found',
    );
    cy.get('[data-cy="feed-scope-all"]').click();
    cy.wait('@feedRequest');
    cy.get('[data-cy="feed-card-trip-lisbon-002"]').should('exist');

    cy.get('[data-cy="feed-location-search"]').type('Reykjavik');
    cy.get('[data-cy="feed-location-submit"]').click();
    cy.wait('@feedRequest');
    cy.get('[data-cy="feed-empty-state"]').should(
      'contain.text',
      'No itineraries found',
    );
    cy.get('[data-cy="feed-location-clear-input"]').click();
    cy.wait('@feedRequest');
    cy.get('[data-cy="feed-card-trip-lisbon-002"]').should('exist');
  });
});
