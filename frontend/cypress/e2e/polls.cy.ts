import fixture from '../fixtures/polls.json';
import photoFixture from '../fixtures/poll-photo.json';
import stress from '../fixtures/polls-stress.json';
import features from '../fixtures/owned-features.json';
import { visitOwnedTrip } from '../support/ownedTrip';
import { visitAsUser } from '../support/auth';

describe('itinerary event polls', () => {
  it('offers one day menu with keyboard navigation and both creation actions', () => {
    cy.viewport(1280, 900);
    visitOwnedTrip();
    cy.get('[data-cy="create-poll-2030-04-01"]').should('not.exist');
    cy.get('[data-cy="add-event-2030-04-01"]').should('not.exist');
    cy.get('[data-cy="add-to-day-2030-04-01"]')
      .scrollIntoView({ offset: { top: -150, left: 0 } })
      .trigger('keydown', { key: 'ArrowDown' });
    cy.get('[data-cy="add-event-2030-04-01"]').should('be.focused');
    cy.screenshot('day-add-menu-desktop', { capture: 'viewport' });
    cy.viewport(390, 844);
    cy.screenshot('day-add-menu-mobile', { capture: 'viewport' });
    cy.get('[data-cy="add-event-2030-04-01"]').trigger('keydown', {
      key: 'ArrowDown',
    });
    cy.get('[data-cy="create-poll-2030-04-01"]')
      .should('be.focused')
      .trigger('keydown', { key: 'Escape' });
    cy.get('[data-cy="add-to-day-2030-04-01"]')
      .should('be.focused')
      .and('have.attr', 'aria-expanded', 'false')
      .click();
    cy.get('[data-cy="add-event-2030-04-01"]').click();
    cy.get('[data-cy="event-title"]').should('be.visible');
    cy.get('[data-cy="event-cancel"]').click();
    cy.get('[data-cy="add-to-day-2030-04-01"]').should('be.focused');
  });

  it('retains a failed draft, publishes, votes and resolves in the same itinerary slot', () => {
    let polls: object[] = [];
    let events: object[] = [];
    let publishAttempts = 0;
    cy.intercept(
      { method: 'GET', pathname: '/destination' },
      { body: { suggestions: [] } },
    );
    cy.intercept('POST', '/trip/*/polls', (request) => {
      expect(request.body.startTime).to.eq(fixture.startTime);
      expect(request.body.endTime).to.eq(fixture.endTime);
      publishAttempts++;
      if (publishAttempts === 1) {
        request.reply({
          statusCode: 500,
          body: { message: 'Try again shortly' },
        });
        return;
      }
      polls = [fixture];
      request.reply({ statusCode: 201, body: fixture });
    }).as('publish');
    cy.intercept('POST', '/trip/*/polls/*/vote', (request) => {
      expect(request.body.optionId).to.eq(fixture.options[1]._id);
      polls = [
        {
          ...fixture,
          votes: [
            { userId: fixture.createdBy, optionId: fixture.options[1]._id },
          ],
        },
      ];
      request.reply({ body: polls[0] });
    }).as('vote');
    cy.intercept('PATCH', '/trip/*/polls/*/close', (request) => {
      const closed = {
        ...fixture,
        status: 'closed',
        eventId: features.event._id,
        winningOptionId: fixture.options[1]._id,
        votes: [
          { userId: fixture.createdBy, optionId: fixture.options[1]._id },
        ],
      };
      polls = [closed];
      events = [
        {
          ...features.event,
          ...fixture.options[1],
          _id: features.event._id,
          startTime: fixture.startTime,
          endTime: fixture.endTime,
          sourcePollId: fixture._id,
        },
      ];
      request.reply({ body: closed });
    }).as('close');
    visitOwnedTrip(undefined, { polls: () => polls, events: () => events });
    cy.get('[data-cy="nav-polls"]').should('not.exist');
    cy.get('[data-cy="add-to-day-2030-04-01"]').click();
    cy.get('[data-cy="create-poll-2030-04-01"]').click();
    cy.get('[data-cy="poll-next"]').click();
    cy.contains('Add a poll question.').should('be.visible');
    cy.get('[data-cy="modal-panel"]').screenshot('poll-form-spacing');
    cy.get('[data-cy="poll-question"]').type(fixture.question);
    cy.get('[data-cy="poll-start"]').clear().type('18:00');
    cy.get('[data-cy="poll-end"]').clear().type('19:30');
    cy.get('[data-cy="poll-start"]').should('have.attr', 'type', 'time');
    cy.get('[data-cy="poll-deadline"]').should('not.exist');
    cy.get('[data-cy="poll-deadline-preset"]').select('custom');
    cy.get('[data-cy="poll-deadline"]').type('2030-03-31T07:00');
    cy.get('[data-cy="poll-next"]').click();
    fixture.options.forEach((option, index) => {
      cy.get(`[data-cy="poll-title-${index}"]`).type(option.title);
      cy.get(`[data-cy="poll-address-${index}"]`).type(option.address);
    });
    cy.get('[data-cy="poll-next"]').click();
    cy.contains(
      'The winning option will be added to this day automatically.',
    ).should('be.visible');
    cy.get('[data-cy="poll-publish"]').click();
    cy.wait('@publish');
    cy.contains('Try again shortly').should('be.visible');
    cy.get('[data-cy="poll-publish"]').click();
    cy.wait('@publish');
    cy.viewport(1280, 1000);
    cy.get(`[data-cy="poll-card-${fixture._id}"]`)
      .scrollIntoView()
      .should('have.css', 'border-top-width', '0px');
    cy.get(`[data-cy="poll-card-${fixture._id}"]`).within(() => {
      cy.get('[data-cy="poll-badge"]')
        .should('be.visible')
        .and('contain.text', 'Group poll');
      cy.get('[data-cy="poll-voting-ends"]')
        .should('be.visible')
        .invoke('text')
        .should(
          'match',
          /^Voting ends in (\d+ (day|days|hour|hours|minute|minutes)|< 1 minute)$/,
        );
      cy.get('fieldset').then(($fieldset) => {
        const optionsBottom = $fieldset[0].getBoundingClientRect().bottom;
        cy.get('[data-cy="poll-voting-ends"]').then(($ends) => {
          const endsRect = $ends[0].getBoundingClientRect();
          expect(endsRect.top).to.be.at.least(optionsBottom);
          cy.get('[data-cy="poll-submit-vote"]').then(($submit) => {
            const submitRect = $submit[0].getBoundingClientRect();
            expect(submitRect.top).to.be.at.least(optionsBottom);
            expect(submitRect.left).to.be.greaterThan(endsRect.right);
          });
        });
      });
    });
    cy.screenshot('poll-ballot-desktop', { capture: 'viewport' });
    cy.viewport(390, 844);
    cy.get(`[data-cy="poll-card-${fixture._id}"]`).scrollIntoView();
    cy.screenshot('poll-ballot-mobile', { capture: 'viewport' });
    cy.get(`[data-cy="poll-card-${fixture._id}"]`).within(() => {
      cy.contains('span', fixture.options[1].title).should(
        'have.css',
        'font-weight',
        '400',
      );
      cy.get(`[data-cy="poll-option-bar-${fixture.options[1]._id}"]`).should(
        'have.attr',
        'style',
        'transform: scaleX(0);',
      );
      cy.contains('label', fixture.options[1].title).click();
      cy.get('[data-cy="poll-submit-vote"]').click();
    });
    cy.wait('@vote');
    cy.get(`[data-cy="poll-option-${fixture.options[1]._id}"]`)
      .should('have.attr', 'data-selected', 'true')
      .within(() => {
        cy.contains('h5', fixture.options[1].title).should(
          'have.css',
          'font-weight',
          '400',
        );
        cy.get('svg.lucide-check').should('not.exist');
        cy.get(`[data-cy="poll-option-bar-${fixture.options[1]._id}"]`).should(
          'have.attr',
          'style',
          'transform: scaleX(1);',
        );
      });
    cy.get('[data-cy="poll-remove-vote"]').should('be.visible');
    cy.contains('Your vote:').should('not.exist');
    cy.get(`[data-cy="poll-actions-${fixture._id}"]`).click();
    cy.contains('button', 'Edit poll').should('not.exist');
    cy.get('[data-cy="poll-end"]').click();
    cy.get('[data-cy="poll-confirm-action"]').click();
    cy.wait('@close');
    cy.get(`[data-cy="event-card-${features.event._id}"]`).should(
      'contain.text',
      'Garden Bistro',
    );
    cy.get(`[data-cy="poll-card-${fixture._id}"]`).should('not.exist');
    cy.get(`[data-cy="event-card-${features.event._id}"]`)
      .find('[data-cy="event-poll-chip"]')
      .should('contain.text', 'Chosen by poll')
      .click();
    cy.contains('Winner').should('be.visible');
  });

  it('lets viewers vote without showing organizer controls', () => {
    cy.intercept('GET', '/trip', { body: [features.trip] });
    cy.intercept(
      {
        method: 'GET',
        hostname: 'localhost',
        pathname: `/trip/${features.trip._id}`,
      },
      {
        body: { ...features.trip, currentUserRole: 'viewer' },
      },
    );
    cy.intercept('GET', '/itinerary*', { body: features.itinerary });
    cy.intercept('GET', '/event?*', { body: [] });
    cy.intercept('GET', '/trip/*/polls', { body: [fixture] });
    cy.intercept('POST', '/trip/*/polls/*/vote', {
      body: {
        ...fixture,
        votes: [
          { userId: fixture.createdBy, optionId: fixture.options[0]._id },
        ],
      },
    }).as('viewerVote');
    visitAsUser(`/trip/${features.trip._id}`, 'viewer');
    cy.contains('label', fixture.options[0].title).click();
    cy.get('[data-cy="poll-submit-vote"]').click();
    cy.wait('@viewerVote');
    cy.get(`[data-cy="poll-actions-${fixture._id}"]`).should('not.exist');
    cy.contains('button', 'Create poll').should('not.exist');
  });

  it('cancels without creating an event', () => {
    let polls: object[] = [fixture];
    cy.intercept('PATCH', '/trip/*/polls/*/cancel', (request) => {
      polls = [{ ...fixture, status: 'cancelled' }];
      request.reply({ body: polls[0] });
    }).as('cancel');
    visitOwnedTrip(undefined, { polls: () => polls });
    cy.get(`[data-cy="poll-actions-${fixture._id}"]`).click();
    cy.get('[data-cy="poll-cancel"]').click();
    cy.get('[data-cy="poll-confirm-action"]').click();
    cy.wait('@cancel');
    cy.get(`[data-cy="poll-card-${fixture._id}"]`).should('not.exist');
    cy.get('[data-cy^="event-card-"]').should('not.exist');
  });

  it('redirects old poll links to the itinerary', () => {
    visitOwnedTrip();
    cy.visit(`/trip/${features.trip._id}?section=polls`);
    cy.location('search').should('eq', '?section=itinerary');
    cy.get('[data-cy="trip-section-itinerary"]').should('be.visible');
  });
  it('keeps six long-address options usable on mobile', () => {
    cy.viewport(390, 844);
    visitOwnedTrip(undefined, { polls: () => [stress] });
    cy.get(`[data-cy="poll-card-${stress._id}"]`).within(() => {
      cy.get('input[type="radio"]').should('have.length', 6);
      cy.contains('label', stress.options[5].title).click();
      cy.get('input[type="radio"]:checked').should(
        'have.value',
        stress.options[5]._id,
      );
    });
    cy.get(`[data-cy="poll-card-${stress._id}"]`).screenshot(
      'poll-six-options-mobile',
    );
    cy.document().then((document) => {
      expect(document.documentElement.scrollWidth).to.be.at.most(
        document.documentElement.clientWidth,
      );
    });
  });

  it('retains itinerary events when loading polls fails', () => {
    visitOwnedTrip(undefined, { events: () => [features.event] });
    cy.intercept(
      { method: 'GET', hostname: 'localhost', pathname: '/trip/*/polls' },
      { statusCode: 500, body: { message: 'Poll service unavailable' } },
    );
    cy.reload();
    cy.contains('Could not refresh polls.', { timeout: 12000 }).should(
      'be.visible',
    );
    cy.get(`[data-cy="event-card-${features.event._id}"]`).should('exist');
    cy.contains('button', 'Retry polls').should('be.visible');
  });
  it('anchors times to the chosen day and offers all deadline presets', () => {
    cy.intercept(
      { method: 'GET', pathname: '/destination' },
      { body: { suggestions: [] } },
    );
    cy.intercept('POST', '/trip/*/polls', (request) => {
      expect(request.body.startTime).to.eq('2030-04-03T18:00:00.000Z');
      expect(request.body.endTime).to.eq('2030-04-03T19:30:00.000Z');
      expect(request.body.deadlinePreset).to.eq('tripStart');
      request.reply({
        body: { ...fixture, ...request.body, options: fixture.options },
      });
    }).as('dayPoll');
    visitOwnedTrip();
    cy.get('[data-cy="add-to-day-2030-04-03"]').click();
    cy.get('[data-cy="create-poll-2030-04-03"]').click();
    cy.get('[data-cy="poll-question"]').type(fixture.question);
    cy.get('[data-cy="poll-start"]').clear().type('18:00');
    cy.get('[data-cy="poll-end"]').clear().type('19:30');
    cy.get('[data-cy="poll-deadline-preset"] option').then((options) => {
      expect([...options].map((option) => option.textContent)).to.deep.eq([
        '24 hr',
        '3 days',
        'One week',
        'Before the trip starts',
        'Custom',
      ]);
    });
    cy.get('[data-cy="poll-deadline"]').should('not.exist');
    cy.get('[data-cy="poll-deadline-preset"]').select('custom');
    cy.get('[data-cy="poll-deadline"]').should('be.visible');
    cy.get('[data-cy="poll-deadline-preset"]').select('tripStart');
    cy.get('[data-cy="poll-deadline"]').should('not.exist');
    cy.get('[data-cy="poll-next"]').click();
    fixture.options.forEach((option, index) => {
      cy.get(`[data-cy="poll-title-${index}"]`).type(option.title);
      cy.get(`[data-cy="poll-address-${index}"]`).type(option.address);
    });
    cy.get('[data-cy="poll-next"]').click();
    cy.get('[data-cy="poll-publish"]').click();
    cy.wait('@dayPoll');
  });

  it('removes the vote immediately and returns to an empty ballot', () => {
    let polls = [
      {
        ...fixture,
        votingStartedAt: fixture.createdAt,
        votes: [
          { userId: fixture.createdBy, optionId: fixture.options[0]._id },
        ],
      },
    ];
    cy.intercept('DELETE', '/trip/*/polls/*/vote', (request) => {
      polls = [{ ...polls[0], votes: [] }];
      request.reply({ delay: 1000, body: polls[0] });
    }).as('removeVote');
    visitOwnedTrip(undefined, { polls: () => polls });
    cy.get(`[data-cy="poll-option-${fixture.options[0]._id}"]`).should(
      'have.attr',
      'data-selected',
      'true',
    );
    cy.get('[data-cy="poll-remove-vote"]').click();
    cy.get(`[data-cy="poll-option-${fixture.options[0]._id}"]`).should(
      'have.attr',
      'data-selected',
      'false',
    );
    cy.wait('@removeVote');
    cy.get(
      `[data-cy="poll-card-${fixture._id}"] input[type="radio"]:checked`,
    ).should('not.exist');
    cy.get('[data-cy="poll-submit-vote"]').should('be.disabled');
    cy.get(`[data-cy="poll-actions-${fixture._id}"]`).click();
    cy.get('[data-cy="poll-edit"]').should('not.exist');
  });

  it('loads place photos and expands notes without showing addresses or event types', () => {
    const photoPoll = {
      ...fixture,
      options: fixture.options.map((option, index) => ({
        ...option,
        placeId: photoFixture.placeIds[index],
      })),
    };
    cy.intercept('GET', '/trip/*/polls/*/options/*/photo', {
      body: { photo: photoFixture.photo },
    }).as('optionPhoto');
    cy.intercept('GET', photoFixture.photo.url, {
      fixture: 'avatar.png',
      headers: { 'content-type': 'image/png' },
    }).as('photoImage');
    visitOwnedTrip(undefined, { polls: () => [photoPoll] });
    cy.get(
      `[data-cy="poll-option-${fixture.options[0]._id}"]`,
    ).scrollIntoView();
    cy.wait('@optionPhoto').its('response.statusCode').should('eq', 200);
    cy.wait('@photoImage').its('response.statusCode').should('eq', 200);
    cy.get(`[data-cy="poll-option-${fixture.options[0]._id}"]`).within(() => {
      cy.get('img').should('be.visible');
      cy.contains(fixture.options[0].notes).should('not.be.visible');
      cy.get(
        `[data-cy="poll-option-details-${fixture.options[0]._id}"]`,
      ).click();
      cy.contains(fixture.options[0].notes).should('be.visible');
      cy.contains('Photo Author').should('be.visible');
      cy.contains(fixture.options[0].address).should('not.exist');
      cy.contains('Restaurant').should('not.exist');
      cy.get(
        `[data-cy="poll-option-details-${fixture.options[0]._id}"]`,
      ).click();
      cy.contains(fixture.options[0].notes).should('not.be.visible');
    });
    cy.wait('@optionPhoto');
    cy.contains('Voting open').should('not.exist');
    cy.contains('Ties use option order').should('not.exist');
  });
});
