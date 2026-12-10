
const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const test = require('node:test');
const express = require('express');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');

const Event = require('../models/event');
const Itinerary = require('../models/itinerary');
const Trip = require('../models/trip');
const User = require('../models/User');
const Friendship = require('../models/Friendship');
const publicItineraryRoutes = require("../routes/publicItineraryRoutes");

test('public itinerary feed supports location search, pagination, and voting status', async (t) => {
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'public-itinerary-search-secret';

  const originalMethods = {
    tripAggregate: Trip.aggregate,
    eventDistinct: Event.distinct,
    itineraryDistinct: Itinerary.distinct,
    userFindById: User.findById,
    friendshipFind: Friendship.find,
  };

  const userId = new mongoose.Types.ObjectId().toString();
  const friendId = new mongoose.Types.ObjectId().toString();
  const otherUserId = new mongoose.Types.ObjectId().toString();

  const upvotedTripId = new mongoose.Types.ObjectId().toString();
  const downvotedTripId = new mongoose.Types.ObjectId().toString();
  const thirdTripId = new mongoose.Types.ObjectId().toString();
  const matchedItineraryId = new mongoose.Types.ObjectId();

  let aggregatePipeline;
  let friendshipFilter;
  let lastEventLocationFilter;
  let matchingEventItineraryIds = [matchedItineraryId];
  let matchingTripIds = [
    new mongoose.Types.ObjectId(upvotedTripId),
    new mongoose.Types.ObjectId(downvotedTripId),
    new mongoose.Types.ObjectId(thirdTripId),
  ];
  let aggregateRecords = [];

  // Mock the authenticated user.
  const user = {
    friends: [friendId],
    upvotedTrips: [new mongoose.Types.ObjectId(upvotedTripId)],
    downvotedTrips: [new mongoose.Types.ObjectId(downvotedTripId)],
  };

  User.findById = (id) => ({
    select: async (fields) => {
      assert.equal(
        fields,
        'friends upvotedTrips downvotedTrips',
      );

      return String(id) === userId ? user : null;
    },
  });

  // Mock accepted friendships.
  Friendship.find = async (filter) => {
    friendshipFilter = filter;

    return [
      {
        requester: userId,
        recipient: friendId,
      },
      {
        requester: otherUserId,
        recipient: userId,
      },
    ];
  };

  // Capture event-based location index lookups.
  Event.distinct = async (field, filter) => {
    assert.equal(field, 'itineraryID');
    lastEventLocationFilter = filter;
    return matchingEventItineraryIds;
  };

  Itinerary.distinct = async (field, filter) => {
    assert.equal(field, 'tripId');
    assert.deepEqual(filter, { _id: { $in: matchingEventItineraryIds } });
    return matchingTripIds;
  };

  // Capture the MongoDB aggregation pipeline.
  Trip.aggregate = async (pipeline) => {
    aggregatePipeline = pipeline;
    return aggregateRecords;
  };

  // Express setup.
  const app = express();
  app.use(express.json());
  app.use("/api/itineraries", publicItineraryRoutes);

  const server = createServer(app);

  await new Promise((resolve) => {
    server.listen(0, '127.0.0.1', resolve);
  });

  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  const token = jwt.sign(
    { id: userId },
    process.env.JWT_SECRET,
  );

const FEED_PATH = '/api/itineraries/feed';

  // Sends an authenticated feed request.
  const sendFeedRequest = async (query = '', authenticated = true) => {
    const response = await fetch(
      `${baseUrl}${FEED_PATH}${query ? `?${query}` : ''}`,
      {
        method: 'GET',
        headers: authenticated
          ? { Authorization: `Bearer ${token}` }
          : {},
      },
    );

    const responseText = await response.text();

    return {
      response,
      data: responseText ? JSON.parse(responseText) : undefined,
    };
  };

  // Restore original methods after the test.
  t.after(async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));

    Trip.aggregate = originalMethods.tripAggregate;
    Event.distinct = originalMethods.eventDistinct;
    Itinerary.distinct = originalMethods.itineraryDistinct;
    User.findById = originalMethods.userFindById;
    Friendship.find = originalMethods.friendshipFind;

    if (previousSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = previousSecret;
    }
  });

  // --------------------------------------------------
  // 1. Reject requests without authentication.
  // --------------------------------------------------

  const unauthenticated = await sendFeedRequest('', false);

  assert.equal(unauthenticated.response.status, 401);

  // --------------------------------------------------
  // 2. Reject invalid pagination values.
  // --------------------------------------------------

  const invalidPage = await sendFeedRequest('page=-1');

  assert.equal(invalidPage.response.status, 400);
  assert.equal(
    invalidPage.data.message,
    'Invalid feed pagination',
  );

  const invalidLimit = await sendFeedRequest('limit=0');

  assert.equal(invalidLimit.response.status, 400);

  const decimalPage = await sendFeedRequest('page=1.5');

  assert.equal(decimalPage.response.status, 400);

  // --------------------------------------------------
  // 3. Search by location and verify aggregation.
  // --------------------------------------------------

  aggregateRecords = [
    {
      tripId: upvotedTripId,
      tripName: 'New York Vacation',
      itineraryLocations: [
        {
          city: 'New York',
          region: 'New York',
          country: 'United States',
          countryCode: 'US',
          continent: 'North America',
        },
      ],
      tripStartDate: '2027-04-01',
      tripEndDate: '2027-04-05',
      isFriend: true,
      createdAt: new Date('2026-10-01'),
      votes: 15,
      owner: {
        id: friendId,
        username: 'friend',
        profile_picture: null,
      },
      itinerary: {
        _id: new mongoose.Types.ObjectId(),
        title: 'New York Trip',
        description: 'Exploring New York',
        startDate: '2027-04-01',
        endDate: '2027-04-05',
      },
    },
    {
      tripId: downvotedTripId,
      tripName: 'Another New York Trip',
      itineraryLocations: [
        {
          city: 'Paris',
          region: 'Île-de-France',
          country: 'France',
          countryCode: 'FR',
          continent: 'Europe',
        },
        {
          city: 'Rome',
          region: 'Lazio',
          country: 'Italy',
          countryCode: 'IT',
          continent: 'Europe',
        },
      ],
      tripStartDate: '2027-05-01',
      tripEndDate: '2027-05-05',
      isFriend: false,
      createdAt: new Date('2026-09-01'),
      votes: 8,
      owner: {
        id: otherUserId,
        username: 'otheruser',
        profile_picture: null,
      },
      itinerary: {
        _id: new mongoose.Types.ObjectId(),
        title: 'City Exploration',
        description: 'Visiting the city',
        startDate: '2027-05-01',
        endDate: '2027-05-05',
      },
    },
    {
      tripId: new mongoose.Types.ObjectId().toString(),
      tripName: 'Third New York Trip',
      tripStartDate: '2027-06-01',
      tripEndDate: '2027-06-05',
      isFriend: false,
      createdAt: new Date('2026-08-01'),
      votes: 3,
      owner: {
        id: otherUserId,
        username: 'otheruser',
        profile_picture: null,
      },
      itinerary: {
        _id: new mongoose.Types.ObjectId(),
        title: 'Another Itinerary',
        description: '',
        startDate: '2027-06-01',
        endDate: '2027-06-05',
      },
    },
  ];

  const searchResponse = await sendFeedRequest(
    'location=New%20York&page=0&limit=2',
  );

  assert.equal(searchResponse.response.status, 200);

  // Only two records should be returned.
  assert.equal(searchResponse.data.items.length, 2);

  // A third record exists, so another page should be available.
  assert.equal(searchResponse.data.nextPage, 1);

  // Verify the event-based location filter and derived display labels.
  assert.deepEqual(lastEventLocationFilter, {
    locationSearchTerms: {
      $regex: 'new york',
    },
  });
  const matchStage = aggregatePipeline.find(
    (stage) => stage.$match,
  );

  assert.ok(matchStage);

  assert.deepEqual(matchStage.$match, {
    isPublic: true,
    _id: { $in: matchingTripIds },
  });
  assert.equal(searchResponse.data.items[0].location, 'New York');
  assert.equal(searchResponse.data.items[1].location, 'Europe');
  assert.equal(searchResponse.data.items[0].itineraryLocations, undefined);

  // Verify pagination.
  const skipStage = aggregatePipeline.find(
    (stage) => stage.$skip !== undefined,
  );

  const limitStage = aggregatePipeline.find(
    (stage) => stage.$limit !== undefined,
  );

  assert.equal(skipStage.$skip, 0);
  assert.equal(limitStage.$limit, 3);

  // Verify accepted friendship lookup.
  assert.equal(friendshipFilter.status, 'accepted');
  assert.deepEqual(friendshipFilter.$or, [
    { requester: userId },
    { recipient: userId },
  ]);

  // --------------------------------------------------
  // 4. Verify voting information is returned.
  // --------------------------------------------------

  const upvotedItem = searchResponse.data.items.find(
    (item) => String(item.tripId) === upvotedTripId,
  );

  assert.ok(upvotedItem);
  assert.equal(upvotedItem.hasUpvoted, true);
  assert.equal(upvotedItem.hasDownvoted, false);

  const downvotedItem = searchResponse.data.items.find(
    (item) => String(item.tripId) === downvotedTripId,
  );

  assert.ok(downvotedItem);
  assert.equal(downvotedItem.hasUpvoted, false);
  assert.equal(downvotedItem.hasDownvoted, true);

  // --------------------------------------------------
  // 5. Verify page two pagination.
  // --------------------------------------------------

  const secondPage = await sendFeedRequest(
    'location=New%20York&page=1&limit=2',
  );

  assert.equal(secondPage.response.status, 200);

  assert.equal(
    aggregatePipeline.find((stage) => stage.$skip !== undefined).$skip,
    2,
  );

  assert.equal(
    aggregatePipeline.find((stage) => stage.$limit !== undefined).$limit,
    3,
  );

  // --------------------------------------------------
  // 6. Verify page size is capped at MAX_PAGE_SIZE (20).
  // --------------------------------------------------

  aggregateRecords = [];

  const cappedPage = await sendFeedRequest('page=1&limit=50');

  assert.equal(cappedPage.response.status, 200);

  assert.equal(
    aggregatePipeline.find((stage) => stage.$skip !== undefined).$skip,
    20,
  );

  assert.equal(
    aggregatePipeline.find((stage) => stage.$limit !== undefined).$limit,
    21,
  );

  // --------------------------------------------------
  // 7. Verify special regex characters are escaped and diacritics folded.
  // --------------------------------------------------

  await sendFeedRequest('location=%C3%8Ele-de-France%20(Paris)');

  assert.deepEqual(lastEventLocationFilter, {
    locationSearchTerms: {
      $regex: 'ile-de-france \\(paris\\)',
    },
  });

  // --------------------------------------------------
  // 8. Verify an empty event match short-circuits with no next page.
  // --------------------------------------------------

  matchingEventItineraryIds = [];
  aggregateRecords = [];

  const emptySearch = await sendFeedRequest('location=Unknown');

  assert.equal(emptySearch.response.status, 200);
  assert.deepEqual(emptySearch.data.items, []);
  assert.equal(emptySearch.data.nextPage, null);

  matchingEventItineraryIds = [matchedItineraryId];

  // --------------------------------------------------
  // 9. Verify scope=friends and sort=recent parameters.
  // --------------------------------------------------

  const friendsRecent = await sendFeedRequest('scope=friends&sort=recent');
  assert.equal(friendsRecent.response.status, 200);

  const friendsMatch = aggregatePipeline.find((stage) => stage.$match);
  assert.equal(friendsMatch.$match.isPublic, true);
  assert.deepEqual(
    friendsMatch.$match.ownerId.$in.map(String).sort(),
    [friendId, otherUserId].sort(),
  );

  const recentSort = aggregatePipeline.find((stage) => stage.$sort);
  assert.deepEqual(recentSort.$sort, {
    'itinerary.createdAt': -1,
    _id: 1,
  });

  // --------------------------------------------------
  // 10. Reject invalid scope and sort parameters.
  // --------------------------------------------------

  const invalidScope = await sendFeedRequest('scope=strangers');
  assert.equal(invalidScope.response.status, 400);
  assert.equal(invalidScope.data.message, 'Invalid feed scope');

  const invalidSort = await sendFeedRequest('sort=trending');
  assert.equal(invalidSort.response.status, 400);
  assert.equal(invalidSort.data.message, 'Invalid feed sort');
});
