const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const test = require('node:test');
const express = require('express');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');

const Poll = require('../models/Poll');
const Trip = require('../models/trip');
const tripRoutes = require('../routes/tripRoutes');

test('POST /trip/:id/polls creates polls for editors and rejects invalid requests', async (t) => {
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'trip-poll-route-secret';

  const original = {
    tripFindById: Trip.findById,
    pollFind: Poll.find,
    pollFindOne: Poll.findOne,
    pollSave: Poll.prototype.save,
  };
  const ids = Object.fromEntries(
    ['trip', 'archivedTrip', 'owner', 'editor', 'viewer', 'stranger'].map(
      (key) => [key, new mongoose.Types.ObjectId().toString()],
    ),
  );
  const makeTrip = (id, archived = false) =>
    new Trip({
      _id: id,
      ownerId: ids.owner,
      users: [ids.owner, ids.editor, ids.viewer],
      viewerIds: [ids.viewer],
      name: 'Poll Test Trip',
      location: 'Test destination',
      startDate: new Date('2030-01-01'),
      endDate: new Date('2030-01-05'),
      archived,
    });
  const trips = new Map([
    [ids.trip, makeTrip(ids.trip)],
    [ids.archivedTrip, makeTrip(ids.archivedTrip, true)],
  ]);
  const polls = [];
  let lastFindFilter;

  Trip.findById = async (id) => trips.get(String(id)) ?? null;
  Poll.find = (filter) => {
    lastFindFilter = filter;
    return {
      sort: async () =>
        polls
          .filter(
            (poll) =>
              String(poll.tripId) === String(filter.tripId) &&
              (filter.status === undefined || poll.status === filter.status),
          )
          .sort((a, b) => b.createdAt - a.createdAt),
    };
  };
  Poll.findOne = async (filter) =>
    polls.find(
      (poll) =>
        String(poll._id) === String(filter._id) &&
        String(poll.tripId) === String(filter.tripId),
    ) ?? null;
  Poll.prototype.save = async function savePoll() {
    await this.validate();
    this.createdAt = new Date();
    this.updatedAt = this.createdAt;
    const existingIndex = polls.findIndex(
      (poll) => String(poll._id) === String(this._id),
    );
    if (existingIndex >= 0) polls[existingIndex] = this;
    else polls.push(this);
    return this;
  };

  const app = express();
  app.use(express.json());
  app.use('/trip', tripRoutes);
  const server = createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  const request = async (path, userId, body, method = 'POST') => {
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${jwt.sign({ id: userId }, process.env.JWT_SECRET)}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
    return { response, data: await response.json() };
  };

  t.after(async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    Trip.findById = original.tripFindById;
    Poll.find = original.pollFind;
    Poll.findOne = original.pollFindOne;
    Poll.prototype.save = original.pollSave;
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  });

  const created = await request(`/trip/${ids.trip}/polls`, ids.editor, {
    question: '  Which activity? ',
    options: [' Museum ', 'Hike'],
    optionUrls: ['https://www.tripadvisor.com', ''],
    expiresAt: '2031-01-01T12:00:00.000Z',
  });
  assert.equal(created.response.status, 201);
  assert.equal(created.data.question, 'Which activity?');
  assert.deepEqual(created.data.options, ['Museum', 'Hike']);
  assert.equal(created.data.createdBy, ids.editor);
  assert.deepEqual(created.data.optionUrls, [
    'https://www.tripadvisor.com/',
    '',
  ]);
  assert.equal(created.data.expiresAt, '2031-01-01T12:00:00.000Z');

  const updated = await request(
    `/trip/${ids.trip}/polls/${created.data._id}`,
    ids.editor,
    {
      question: 'Updated activity?',
      options: ['Museum', 'Gallery'],
      optionUrls: ['https://example.com/museum', ''],
    },
    'PATCH',
  );
  assert.equal(updated.response.status, 200);
  assert.equal(updated.data.question, 'Updated activity?');
  assert.deepEqual(updated.data.options, ['Museum', 'Gallery']);
  assert.equal(polls.length, 1);

  const firstVote = await request(
    `/trip/${ids.trip}/polls/${created.data._id}/vote`,
    ids.editor,
    { optionIndex: 0 },
  );
  assert.equal(firstVote.response.status, 200);
  assert.deepEqual(firstVote.data.voteCounts, [1, 0]);
  assert.equal(firstVote.data.totalVotes, 1);
  assert.equal(firstVote.data.userVote, 0);

  const changedVote = await request(
    `/trip/${ids.trip}/polls/${created.data._id}/vote`,
    ids.editor,
    { optionIndex: 1 },
  );
  assert.equal(changedVote.response.status, 200);
  assert.deepEqual(changedVote.data.voteCounts, [0, 1]);
  assert.equal(changedVote.data.totalVotes, 1);
  assert.equal(changedVote.data.userVote, 1);

  const repeatedVote = await request(
    `/trip/${ids.trip}/polls/${created.data._id}/vote`,
    ids.editor,
    { optionIndex: 1 },
  );
  assert.equal(repeatedVote.response.status, 200);
  assert.deepEqual(repeatedVote.data.voteCounts, [0, 1]);
  assert.equal(repeatedVote.data.totalVotes, 1);

  const missingVoteOption = await request(
    `/trip/${ids.trip}/polls/${created.data._id}/vote`,
    ids.viewer,
    {},
  );
  assert.equal(missingVoteOption.response.status, 400);

  const secondVoter = await request(
    `/trip/${ids.trip}/polls/${created.data._id}/vote`,
    ids.owner,
    { optionIndex: 0 },
  );
  assert.equal(secondVoter.response.status, 200);
  assert.deepEqual(secondVoter.data.voteCounts, [1, 1]);
  assert.equal(secondVoter.data.totalVotes, 2);

  const activePoll = polls.find(
    (poll) => String(poll._id) === String(created.data._id),
  );
  activePoll.expiresAt = new Date(Date.now() - 60_000);
  const expiredVote = await request(
    `/trip/${ids.trip}/polls/${created.data._id}/vote`,
    ids.owner,
    { optionIndex: 1 },
  );
  assert.equal(expiredVote.response.status, 409);
  assert.equal(activePoll.status, 'closed');
  assert.ok(activePoll.closedAt);
  activePoll.status = 'active';
  activePoll.expiresAt = null;
  activePoll.closedAt = null;

  const invalidVoteOption = await request(
    `/trip/${ids.trip}/polls/${created.data._id}/vote`,
    ids.viewer,
    { optionIndex: 99 },
  );
  assert.equal(invalidVoteOption.response.status, 400);

  const strangerVote = await request(
    `/trip/${ids.trip}/polls/${created.data._id}/vote`,
    ids.stranger,
    { optionIndex: 0 },
  );
  assert.equal(strangerVote.response.status, 404);

  const archivedVote = await request(
    `/trip/${ids.archivedTrip}/polls/${created.data._id}/vote`,
    ids.owner,
    { optionIndex: 0 },
  );
  assert.equal(archivedVote.response.status, 409);

  activePoll.status = 'closed';
  const closedVote = await request(
    `/trip/${ids.trip}/polls/${created.data._id}/vote`,
    ids.owner,
    { optionIndex: 0 },
  );
  assert.equal(closedVote.response.status, 409);
  activePoll.status = 'active';

  const creatorClose = await request(
    `/trip/${ids.trip}/polls/${created.data._id}/close`,
    ids.editor,
    {},
    'PATCH',
  );
  assert.equal(creatorClose.response.status, 200);
  assert.equal(creatorClose.data.status, 'closed');
  assert.ok(creatorClose.data.closedAt);
  activePoll.status = 'active';
  activePoll.closedAt = null;

  const ownerClose = await request(
    `/trip/${ids.trip}/polls/${created.data._id}/close`,
    ids.owner,
    {},
    'PATCH',
  );
  assert.equal(ownerClose.response.status, 200);
  assert.equal(ownerClose.data.status, 'closed');
  activePoll.status = 'active';
  activePoll.closedAt = null;

  const viewerClose = await request(
    `/trip/${ids.trip}/polls/${created.data._id}/close`,
    ids.viewer,
    {},
    'PATCH',
  );
  assert.equal(viewerClose.response.status, 403);

  const strangerClose = await request(
    `/trip/${ids.trip}/polls/${created.data._id}/close`,
    ids.stranger,
    {},
    'PATCH',
  );
  assert.equal(strangerClose.response.status, 404);

  const archivedClose = await request(
    `/trip/${ids.archivedTrip}/polls/${created.data._id}/close`,
    ids.owner,
    {},
    'PATCH',
  );
  assert.equal(archivedClose.response.status, 409);

  activePoll.status = 'closed';
  activePoll.closedAt = new Date();
  const repeatedClose = await request(
    `/trip/${ids.trip}/polls/${created.data._id}/close`,
    ids.editor,
    {},
    'PATCH',
  );
  assert.equal(repeatedClose.response.status, 200);
  assert.equal(repeatedClose.data.status, 'closed');
  activePoll.status = 'active';
  activePoll.closedAt = null;

  const deniedCreatorUpdate = await request(
    `/trip/${ids.trip}/polls/${created.data._id}`,
    ids.owner,
    {
      question: 'Owner cannot edit?',
      options: ['A', 'B'],
      optionUrls: ['', ''],
    },
    'PATCH',
  );
  assert.equal(deniedCreatorUpdate.response.status, 403);

  const list = await fetch(
    `http://127.0.0.1:${server.address().port}/trip/${ids.trip}/polls`,
    {
      headers: {
        Authorization: `Bearer ${jwt.sign({ id: ids.viewer }, process.env.JWT_SECRET)}`,
      },
    },
  );
  assert.equal(list.status, 200);
  const listedPolls = await list.json();
  assert.equal(listedPolls.length, 1);
  assert.equal(lastFindFilter.status, undefined);

  const duplicate = await request(`/trip/${ids.trip}/polls`, ids.owner, {
    question: 'Question?',
    options: ['Same', ' same '],
  });
  assert.equal(duplicate.response.status, 400);

  const oneOption = await request(`/trip/${ids.trip}/polls`, ids.owner, {
    question: 'Question?',
    options: ['Only option'],
  });
  assert.equal(oneOption.response.status, 400);

  const tooManyOptions = await request(`/trip/${ids.trip}/polls`, ids.owner, {
    question: 'Question?',
    options: ['A', 'B', 'C', 'D', 'E', 'F', 'G'],
  });
  assert.equal(tooManyOptions.response.status, 400);

  const pastExpiration = await request(`/trip/${ids.trip}/polls`, ids.owner, {
    question: 'Question?',
    options: ['A', 'B'],
    expiresAt: '2020-01-01T12:00:00.000Z',
  });
  assert.equal(pastExpiration.response.status, 400);

  const deniedViewer = await request(`/trip/${ids.trip}/polls`, ids.viewer, {
    question: 'Question?',
    options: ['A', 'B'],
  });
  assert.equal(deniedViewer.response.status, 403);

  const stranger = await request(`/trip/${ids.trip}/polls`, ids.stranger, {
    question: 'Question?',
    options: ['A', 'B'],
  });
  assert.equal(stranger.response.status, 404);

  const archived = await request(
    `/trip/${ids.archivedTrip}/polls`,
    ids.owner,
    { question: 'Question?', options: ['A', 'B'] },
  );
  assert.equal(archived.response.status, 409);

  const invalidTrip = await request('/trip/not-an-id/polls', ids.owner, {
    question: 'Question?',
    options: ['A', 'B'],
  });
  assert.equal(invalidTrip.response.status, 400);
});
