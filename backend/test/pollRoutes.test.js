const assert = require("node:assert/strict");
const test = require("node:test");
const express = require("express");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const Poll = require("../models/Poll");
const Trip = require("../models/trip");
const Itinerary = require("../models/itinerary");
const Event = require("../models/event");
const routes = require("../routes/tripRoutes");
const { sweepExpiredPolls } = require("../utils/pollResolution");

// Staged transaction harness verifies atomic commit/rollback and session propagation.
// MongoDB itself supplies write-conflict retries; the harness serializes competing callers.
test("event poll routes and deadline worker preserve ballots and create exactly one event", async (t) => {
  const oldSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = "poll-test";
  const ids = Object.fromEntries(
    ["trip", "owner", "editor", "viewer", "stranger", "itinerary"].map(
      (key) => [key, new mongoose.Types.ObjectId().toString()],
    ),
  );
  let state = {
    trip: {
      _id: ids.trip,
      ownerId: ids.owner,
      users: [ids.owner, ids.editor, ids.viewer],
      viewerIds: [ids.viewer],
      archived: false,
      startDate: "2035-01-01",
      endDate: "2035-01-05",
    },
    polls: {},
    events: {},
  };
  let active;
  let queue = Promise.resolve();
  let failCommit = false;
  const check = (options) => {
    assert.equal(options?.session, active);
    assert.ok(active);
    return active.state;
  };
  t.mock.method(mongoose.connection, "transaction", (callback) => {
    const pending = queue.then(async () => {
      active = { state: structuredClone(state) };
      try {
        const result = await callback(active);
        if (failCommit) throw new Error("Injected commit failure");
        state = active.state;
        return result;
      } finally {
        active = undefined;
      }
    });
    queue = pending.catch(() => {});
    return pending;
  });
  t.mock.method(Trip, "findById", async (id, _, options) => {
    const source = options ? check(options) : state;
    return String(id) === ids.trip ? source.trip : null;
  });
  t.mock.method(Trip, "findOneAndUpdate", async (filter, _, options) => {
    const source = check(options);
    return !source.trip.archived && String(filter._id) === ids.trip
      ? source.trip
      : null;
  });
  t.mock.method(Itinerary, "findOne", async (_, __, options) => {
    check(options);
    return { _id: ids.itinerary };
  });
  t.mock.method(Poll, "findOne", async (filter, _, options) => {
    const record = (options ? check(options) : state).polls[String(filter._id)];
    return record && String(record.tripId) === String(filter.tripId)
      ? Poll.hydrate(record)
      : null;
  });
  t.mock.method(Poll, "findById", async (id, _, options) => {
    const record = check(options).polls[String(id)];
    return record ? Poll.hydrate(record) : null;
  });
  t.mock.method(Poll, "find", (filter) => ({
    sort: async () =>
      Object.values(state.polls).filter(
        (poll) => String(poll.tripId) === String(filter.tripId),
      ),
    select: async () =>
      Object.values(state.polls).filter(
        (poll) =>
          poll.status === "active" && new Date(poll.expiresAt) <= new Date(),
      ),
  }));
  t.mock.method(Poll.prototype, "save", async function (options) {
    const source = check(options);
    await this.validate();
    source.polls[String(this._id)] = JSON.parse(JSON.stringify(this));
    return this;
  });
  t.mock.method(Event, "create", async (records, options) => {
    const source = check(options);
    const event = new Event(records[0]);
    await event.validate();
    assert.ok(
      !Object.values(source.events).some(
        (item) => String(item.sourcePollId) === String(event.sourcePollId),
      ),
    );
    source.events[String(event._id)] = JSON.parse(JSON.stringify(event));
    return [event];
  });
  const app = express();
  app.use(express.json());
  app.use("/trip", routes);
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    if (oldSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = oldSecret;
  });
  const request = async (
    path,
    user = ids.editor,
    body = {},
    method = "POST",
  ) => {
    const response = await fetch(
      `http://127.0.0.1:${server.address().port}/trip/${ids.trip}/polls${path}`,
      {
        method,
        headers: {
          Authorization: `Bearer ${jwt.sign({ id: user }, process.env.JWT_SECRET)}`,
          "Content-Type": "application/json",
        },
        ...(method !== "GET" ? { body: JSON.stringify(body) } : {}),
      },
    );
    return { status: response.status, body: await response.json() };
  };
  const draft = {
    question: "Dinner?",
    startTime: "2035-01-02T18:00:00Z",
    endTime: "2035-01-02T19:00:00Z",
    expiresAt: "2035-01-01T12:00:00Z",
    options: [
      {
        title: "Cafe",
        address: "1 Main St",
        eventType: "restaurant",
        notes: "Window seat",
        referenceUrl: "https://example.com",
      },
      { title: "Bistro", address: "2 Main St", eventType: "restaurant" },
    ],
  };
  assert.equal((await request("", ids.viewer, draft)).status, 403);
  assert.equal((await request("", ids.stranger, draft)).status, 404);
  assert.equal(
    (await request("", ids.editor, { ...draft, options: ["A", "B"] })).status,
    400,
  );
  const created = await request("", ids.editor, draft);
  assert.equal(created.status, 201);
  const poll = created.body;
  const path = `/${poll._id}`;
  assert.equal(
    (
      await request(
        path,
        ids.editor,
        { ...draft, question: "Which dinner?" },
        "PATCH",
      )
    ).status,
    200,
  );
  assert.equal(
    (
      await request(
        `${path}/options/${state.polls[poll._id].options[0]._id}/photo`,
        ids.viewer,
        {},
        "GET",
      )
    ).body.photo,
    null,
  );
  assert.equal(
    (
      await request(
        `${path}/options/${state.polls[poll._id].options[0]._id}/photo`,
        ids.stranger,
        {},
        "GET",
      )
    ).status,
    404,
  );
  assert.equal(
    (await request(`${path}/options/bad/photo`, ids.viewer, {}, "GET")).status,
    400,
  );
  const updated = state.polls[poll._id];
  const optionId = updated.options[1]._id;
  const otherId = updated.options[0]._id;
  assert.equal(
    (await request(`${path}/vote`, ids.viewer, { optionId: "bad" })).status,
    400,
  );
  await Promise.all([
    request(`${path}/vote`, ids.viewer, { optionId }),
    request(`${path}/vote`, ids.owner, { optionId: otherId }),
  ]);
  assert.equal(state.polls[poll._id].votes.length, 2);
  assert.equal(
    (await request(`${path}/vote`, ids.viewer, { optionId: otherId })).status,
    200,
  );
  assert.equal(state.polls[poll._id].votes.length, 2);
  assert.equal(
    (await request(`${path}/vote`, ids.viewer, {}, "DELETE")).status,
    200,
  );
  assert.equal(state.polls[poll._id].votes.length, 1);
  assert.equal(
    (await request(`${path}/vote`, ids.owner, {}, "DELETE")).status,
    200,
  );
  assert.equal(state.polls[poll._id].votes.length, 0);
  assert.ok(state.polls[poll._id].votingStartedAt);
  assert.equal(
    (await request(path, ids.editor, draft, "PATCH")).status,
    409,
    "details stay locked after all votes are removed",
  );
  await request(`${path}/vote`, ids.viewer, { optionId: otherId });
  assert.equal((await request(path, ids.editor, draft, "PATCH")).status, 409);
  assert.equal(
    (await request(`${path}/close`, ids.viewer, {}, "PATCH")).status,
    403,
  );
  failCommit = true;
  assert.equal(
    (await request(`${path}/close`, ids.owner, {}, "PATCH")).status,
    500,
  );
  assert.equal(state.polls[poll._id].status, "active");
  assert.equal(Object.keys(state.events).length, 0);
  failCommit = false;
  const closings = await Promise.all([
    request(`${path}/close`, ids.owner, {}, "PATCH"),
    request(`${path}/close`, ids.editor, {}, "PATCH"),
  ]);
  assert.ok(closings.every((result) => result.status === 200));
  assert.equal(Object.keys(state.events).length, 1);
  const event = Object.values(state.events)[0];
  assert.equal(event.title, "Cafe");
  assert.equal(event.address, "1 Main St");
  assert.equal(event.cost, 0);
  assert.equal(event.notes, "Window seat\n\nhttps://example.com/");
  assert.equal(
    (await request(`${path}/vote`, ids.viewer, { optionId })).status,
    409,
  );
  delete state.events[event._id];
  await request(`${path}/close`, ids.owner, {}, "PATCH");
  assert.equal(
    Object.keys(state.events).length,
    0,
    "deleted event is never recreated",
  );

  const cancelPoll = (await request("", ids.editor, draft)).body;
  assert.equal(
    (await request(`/${cancelPoll._id}/cancel`, ids.editor, {}, "PATCH")).body
      .status,
    "cancelled",
  );
  assert.equal(Object.keys(state.events).length, 0);
  const overdue = (await request("", ids.editor, draft)).body;
  state.polls[overdue._id].expiresAt = "2000-01-01T00:00:00Z";
  await Promise.all([
    sweepExpiredPolls(),
    request(`/${overdue._id}/close`, ids.owner, {}, "PATCH"),
  ]);
  assert.equal(
    state.polls[overdue._id].winningOptionId,
    overdue.options[0]._id,
  );
  assert.equal(Object.keys(state.events).length, 1);
  await sweepExpiredPolls();
  assert.equal(Object.keys(state.events).length, 1);

  const late = (await request("", ids.editor, draft)).body;
  state.polls[late._id].expiresAt = "2000-01-01T00:00:00Z";
  assert.equal(
    (
      await request(`/${late._id}/vote`, ids.viewer, {
        optionId: late.options[1]._id,
      })
    ).status,
    409,
  );
  assert.equal(
    state.polls[late._id].status,
    "closed",
    "late vote rejection commits resolution",
  );
  assert.equal(
    (await request(`/${late._id}/vote`, ids.viewer, {}, "DELETE")).status,
    409,
    "resolved ballots cannot be removed",
  );
  const archived = (await request("", ids.editor, draft)).body;
  state.polls[archived._id].expiresAt = "2000-01-01T00:00:00Z";
  state.trip.archived = true;
  await sweepExpiredPolls();
  assert.equal(state.polls[archived._id].status, "active");
  assert.equal(
    (
      await request(`/${archived._id}/vote`, ids.viewer, {
        optionId: archived.options[0]._id,
      })
    ).status,
    409,
  );
  assert.equal(
    (await request(`/${archived._id}/vote`, ids.viewer, {}, "DELETE")).status,
    409,
  );
  assert.equal((await request("", ids.viewer, {}, "GET")).status, 200);
});
