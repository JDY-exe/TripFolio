
const assert = require("node:assert/strict");
const { createServer } = require("node:http");
const test = require("node:test");
const express = require("express");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");

const User = require("../models/User");
const Trip = require("../models/trip");
const Itinerary = require("../models/itinerary");
const Photo = require("../models/Photo");
const Event = require("../models/event");
const Reservation = require("../models/Reservation");
const TripInvitation = require("../models/TripInvitation");
const Friendship = require("../models/Friendship");

const adminRoutes = require("../routes/adminRoutes");

const TEST_SECRET = "admin-routes-test-secret";

function mockQuery(value) {
  return {
    select() {
      return this;
    },
    sort() {
      return this;
    },
    lean: async () => value,
    then(resolve, reject) {
      return Promise.resolve(value).then(resolve, reject);
    },
  };
}

async function createTestServer(t) {
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = TEST_SECRET;

  const app = express();
  app.use(express.json());
  app.use("/admin", adminRoutes);

  const server = createServer(app);

  await new Promise((resolve) => {
    server.listen(0, "127.0.0.1", resolve);
  });

  t.after(async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));

    if (previousSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = previousSecret;
    }
  });

  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  function createToken(userId) {
    return jwt.sign(
      { id: userId },
      process.env.JWT_SECRET
    );
  }

  return { baseUrl, createToken };
}

test("an admin can retrieve their admin status", async (t) => {
  const { baseUrl, createToken } = await createTestServer(t);

  const userId = new mongoose.Types.ObjectId().toString();

  const user = {
    _id: userId,
    isAdmin: true,
  };

  t.mock.method(User, "findById", () => mockQuery(user));

  const response = await fetch(`${baseUrl}/admin/status`, {
    headers: {
      Authorization: `Bearer ${createToken(userId)}`,
    },
  });

  const data = await response.json();

  assert.equal(response.status, 200);
  assert.equal(data.isAdmin, true);
});

test("a regular user can retrieve their admin status", async (t) => {
  const { baseUrl, createToken } = await createTestServer(t);

  const userId = new mongoose.Types.ObjectId().toString();

  const user = {
    _id: userId,
    isAdmin: false,
  };

  t.mock.method(User, "findById", () => mockQuery(user));

  const response = await fetch(`${baseUrl}/admin/status`, {
    headers: {
      Authorization: `Bearer ${createToken(userId)}`,
    },
  });

  const data = await response.json();

  assert.equal(response.status, 200);
  assert.equal(data.isAdmin, false);
});

test("admin status returns 404 when the user does not exist", async (t) => {
  const { baseUrl, createToken } = await createTestServer(t);

  const userId = new mongoose.Types.ObjectId().toString();

  t.mock.method(User, "findById", () => mockQuery(null));

  const response = await fetch(`${baseUrl}/admin/status`, {
    headers: {
      Authorization: `Bearer ${createToken(userId)}`,
    },
  });

  const data = await response.json();

  assert.equal(response.status, 404);
  assert.equal(data.message, "User not found");
});

test("an admin can elevate an existing user", async (t) => {
  const { baseUrl, createToken } = await createTestServer(t);

  const adminId = new mongoose.Types.ObjectId().toString();
  const targetId = new mongoose.Types.ObjectId().toString();

  const admin = {
    _id: adminId,
    isAdmin: true,
  };

  const target = {
    _id: targetId,
    username: "testuser",
    isAdmin: false,
    saveCalls: 0,

    async save() {
      this.saveCalls++;
    },
  };

  t.mock.method(User, "findById", () => mockQuery(admin));
  t.mock.method(User, "findOne", () => mockQuery(target));

  const response = await fetch(`${baseUrl}/admin/elevate`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${createToken(adminId)}`,
    },
    body: JSON.stringify({
      username: "testuser",
    }),
  });

  const data = await response.json();

  assert.equal(response.status, 200);
  assert.equal(data.message, "User successfully elevated to admin");

  assert.equal(target.isAdmin, true);
  assert.equal(target.saveCalls, 1);
});

test("a regular user cannot elevate another user", async (t) => {
  const { baseUrl, createToken } = await createTestServer(t);

  const userId = new mongoose.Types.ObjectId().toString();

  const user = {
    _id: userId,
    isAdmin: false,
  };

  t.mock.method(User, "findById", () => mockQuery(user));

  const response = await fetch(`${baseUrl}/admin/elevate`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${createToken(userId)}`,
    },
    body: JSON.stringify({
      username: "testuser",
    }),
  });

  const data = await response.json();

  assert.equal(response.status, 403);
  assert.equal(data.message, "Admin access required");
});

test("elevating a user requires a username", async (t) => {
  const { baseUrl, createToken } = await createTestServer(t);

  const adminId = new mongoose.Types.ObjectId().toString();

  t.mock.method(User, "findById", () =>
    mockQuery({ _id: adminId, isAdmin: true })
  );

  const response = await fetch(`${baseUrl}/admin/elevate`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${createToken(adminId)}`,
    },
    body: JSON.stringify({ username: "   " }),
  });

  const data = await response.json();

  assert.equal(response.status, 400);
  assert.equal(data.message, "Username is required");
});

test("elevating a nonexistent user returns 404", async (t) => {
  const { baseUrl, createToken } = await createTestServer(t);

  const adminId = new mongoose.Types.ObjectId().toString();

  t.mock.method(User, "findById", () =>
    mockQuery({ _id: adminId, isAdmin: true })
  );

  t.mock.method(User, "findOne", () => mockQuery(null));

  const response = await fetch(`${baseUrl}/admin/elevate`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${createToken(adminId)}`,
    },
    body: JSON.stringify({
      username: "missinguser",
    }),
  });

  assert.equal(response.status, 404);
});

test("an already-admin user cannot be elevated again", async (t) => {
  const { baseUrl, createToken } = await createTestServer(t);

  const adminId = new mongoose.Types.ObjectId().toString();

  const existingAdmin = {
    _id: new mongoose.Types.ObjectId(),
    username: "existingadmin",
    isAdmin: true,
  };

  t.mock.method(User, "findById", () =>
    mockQuery({ _id: adminId, isAdmin: true })
  );

  t.mock.method(User, "findOne", () =>
    mockQuery(existingAdmin)
  );

  const response = await fetch(`${baseUrl}/admin/elevate`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${createToken(adminId)}`,
    },
    body: JSON.stringify({
      username: "existingadmin",
    }),
  });

  const data = await response.json();

  assert.equal(response.status, 400);
  assert.equal(data.message, "User is already an admin");
});

test("an admin can make a public trip private", async (t) => {
  const { baseUrl, createToken } = await createTestServer(t);

  const adminId = new mongoose.Types.ObjectId().toString();
  const tripId = new mongoose.Types.ObjectId().toString();

  const admin = {
    _id: adminId,
    isAdmin: true,
  };

  const trip = {
    _id: tripId,
    name: "Summer Vacation",
    isPublic: true,
    saveCalls: 0,

    async save() {
      this.saveCalls++;
    },
  };

  t.mock.method(User, "findById", () => mockQuery(admin));
  t.mock.method(Trip, "findById", async () => trip);

  const response = await fetch(
    `${baseUrl}/admin/trips/${tripId}/make-private`,
    {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${createToken(adminId)}`,
      },
    }
  );

  const data = await response.json();

  assert.equal(response.status, 200);
  assert.equal(data.message, "Trip successfully made private");
  assert.equal(data.trip.isPublic, false);

  assert.equal(trip.isPublic, false);
  assert.equal(trip.saveCalls, 1);
});

test("a regular user cannot make a trip private", async (t) => {
  const { baseUrl, createToken } = await createTestServer(t);

  const userId = new mongoose.Types.ObjectId().toString();
  const tripId = new mongoose.Types.ObjectId().toString();

  t.mock.method(User, "findById", () =>
    mockQuery({ _id: userId, isAdmin: false })
  );

  const response = await fetch(
    `${baseUrl}/admin/trips/${tripId}/make-private`,
    {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${createToken(userId)}`,
      },
    }
  );

  assert.equal(response.status, 403);
});

test("making a trip private rejects an invalid trip ID", async (t) => {
  const { baseUrl, createToken } = await createTestServer(t);

  const adminId = new mongoose.Types.ObjectId().toString();

  t.mock.method(User, "findById", () =>
    mockQuery({ _id: adminId, isAdmin: true })
  );

  const response = await fetch(
    `${baseUrl}/admin/trips/invalid-id/make-private`,
    {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${createToken(adminId)}`,
      },
    }
  );

  const data = await response.json();

  assert.equal(response.status, 400);
  assert.equal(data.message, "Invalid trip ID");
});

test("making a nonexistent trip private returns 404", async (t) => {
  const { baseUrl, createToken } = await createTestServer(t);

  const adminId = new mongoose.Types.ObjectId().toString();
  const tripId = new mongoose.Types.ObjectId().toString();

  t.mock.method(User, "findById", () =>
    mockQuery({ _id: adminId, isAdmin: true })
  );

  t.mock.method(Trip, "findById", async () => null);

  const response = await fetch(
    `${baseUrl}/admin/trips/${tripId}/make-private`,
    {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${createToken(adminId)}`,
      },
    }
  );

  assert.equal(response.status, 404);
});

test("an already-private trip cannot be made private again", async (t) => {
  const { baseUrl, createToken } = await createTestServer(t);

  const adminId = new mongoose.Types.ObjectId().toString();
  const tripId = new mongoose.Types.ObjectId().toString();

  t.mock.method(User, "findById", () =>
    mockQuery({ _id: adminId, isAdmin: true })
  );

  const trip = {
    _id: tripId,
    isPublic: false,
    saveCalls: 0,

    async save() {
      this.saveCalls++;
    },
  };

  t.mock.method(Trip, "findById", async () => trip);

  const response = await fetch(
    `${baseUrl}/admin/trips/${tripId}/make-private`,
    {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${createToken(adminId)}`,
      },
    }
  );

  const data = await response.json();

  assert.equal(response.status, 400);
  assert.equal(data.message, "Trip is already private");
  assert.equal(trip.isPublic, false);
  assert.equal(trip.saveCalls, 0);
});

test("an admin can retrieve a user's public trips", async (t) => {
  const { baseUrl, createToken } = await createTestServer(t);

  const adminId = new mongoose.Types.ObjectId().toString();
  const targetId = new mongoose.Types.ObjectId();

  const admin = {
    _id: adminId,
    isAdmin: true,
  };

  const target = {
    _id: targetId,
    username: "testuser",
  };

  const publicTrips = [
    {
      _id: new mongoose.Types.ObjectId(),
      name: "Paris Vacation",
      location: "Paris",
      startDate: new Date("2026-06-01"),
      endDate: new Date("2026-06-07"),
    },
    {
      _id: new mongoose.Types.ObjectId(),
      name: "Japan Vacation",
      location: "Tokyo",
      startDate: new Date("2026-07-01"),
      endDate: new Date("2026-07-10"),
    },
  ];

  t.mock.method(User, "findById", () => mockQuery(admin));
  t.mock.method(User, "findOne", () => mockQuery(target));

  t.mock.method(Trip, "find", (filter) => {
    assert.equal(String(filter.ownerId), String(targetId));
    assert.equal(filter.isPublic, true);

    return mockQuery(publicTrips);
  });

  const response = await fetch(
    `${baseUrl}/admin/users/testuser/public-trips`,
    {
      headers: {
        Authorization: `Bearer ${createToken(adminId)}`,
      },
    }
  );

  const data = await response.json();

  assert.equal(response.status, 200);
  assert.equal(data.username, "testuser");
  assert.equal(data.trips.length, 2);

  assert.equal(data.trips[0].name, "Paris Vacation");
  assert.equal(data.trips[1].name, "Japan Vacation");
});

test("a regular user cannot retrieve another user's public trips through the admin route", async (t) => {
  const { baseUrl, createToken } = await createTestServer(t);

  const userId = new mongoose.Types.ObjectId().toString();

  t.mock.method(User, "findById", () =>
    mockQuery({ _id: userId, isAdmin: false })
  );

  const response = await fetch(
    `${baseUrl}/admin/users/testuser/public-trips`,
    {
      headers: {
        Authorization: `Bearer ${createToken(userId)}`,
      },
    }
  );

  assert.equal(response.status, 403);
});

test("retrieving public trips for a nonexistent user returns 404", async (t) => {
  const { baseUrl, createToken } = await createTestServer(t);

  const adminId = new mongoose.Types.ObjectId().toString();

  t.mock.method(User, "findById", () =>
    mockQuery({ _id: adminId, isAdmin: true })
  );

  t.mock.method(User, "findOne", () => mockQuery(null));

  const response = await fetch(
    `${baseUrl}/admin/users/missinguser/public-trips`,
    {
      headers: {
        Authorization: `Bearer ${createToken(adminId)}`,
      },
    }
  );

  assert.equal(response.status, 404);
});

test("retrieving public trips requires a username", async (t) => {
  const { baseUrl, createToken } = await createTestServer(t);

  const adminId = new mongoose.Types.ObjectId().toString();

  t.mock.method(User, "findById", () =>
    mockQuery({ _id: adminId, isAdmin: true })
  );

  const response = await fetch(
    `${baseUrl}/admin/users/%20/public-trips`,
    {
      headers: {
        Authorization: `Bearer ${createToken(adminId)}`,
      },
    }
  );

  assert.equal(response.status, 400);
});

test("an admin cannot delete their own account", async (t) => {
  const { baseUrl, createToken } = await createTestServer(t);

  const adminId = new mongoose.Types.ObjectId().toString();

  const admin = {
    _id: adminId,
    username: "admin",
    isAdmin: true,
  };

  t.mock.method(User, "findById", () => mockQuery(admin));
  t.mock.method(User, "findOne", () => mockQuery(admin));

  const response = await fetch(
    `${baseUrl}/admin/users/admin`,
    {
      method: "DELETE",
      headers: {
        Authorization: `Bearer ${createToken(adminId)}`,
      },
    }
  );

  const data = await response.json();

  assert.equal(response.status, 400);
  assert.equal(data.message, "You cannot delete your own account");
});

test("an admin cannot delete the last admin account", async (t) => {
  const { baseUrl, createToken } = await createTestServer(t);

  const adminId = new mongoose.Types.ObjectId().toString();
  const targetId = new mongoose.Types.ObjectId().toString();

  const requester = {
    _id: adminId,
    isAdmin: true,
  };

  const target = {
    _id: targetId,
    username: "lastadmin",
    isAdmin: true,
  };

  t.mock.method(User, "findById", () => mockQuery(requester));
  t.mock.method(User, "findOne", () => mockQuery(target));

  t.mock.method(User, "countDocuments", async (filter) => {
    assert.deepEqual(filter, { isAdmin: true });
    return 1;
  });

  const response = await fetch(
    `${baseUrl}/admin/users/lastadmin`,
    {
      method: "DELETE",
      headers: {
        Authorization: `Bearer ${createToken(adminId)}`,
      },
    }
  );

  const data = await response.json();

  assert.equal(response.status, 400);
  assert.equal(data.message, "Cannot delete the last admin account");
});

test("deleting a nonexistent user returns 404", async (t) => {
  const { baseUrl, createToken } = await createTestServer(t);

  const adminId = new mongoose.Types.ObjectId().toString();

  t.mock.method(User, "findById", () =>
    mockQuery({ _id: adminId, isAdmin: true })
  );

  t.mock.method(User, "findOne", () => mockQuery(null));

  const response = await fetch(
    `${baseUrl}/admin/users/missinguser`,
    {
      method: "DELETE",
      headers: {
        Authorization: `Bearer ${createToken(adminId)}`,
      },
    }
  );

  assert.equal(response.status, 404);
});

test("a regular user cannot delete another user", async (t) => {
  const { baseUrl, createToken } = await createTestServer(t);

  const userId = new mongoose.Types.ObjectId().toString();

  t.mock.method(User, "findById", () =>
    mockQuery({ _id: userId, isAdmin: false })
  );

  const response = await fetch(
    `${baseUrl}/admin/users/testuser`,
    {
      method: "DELETE",
      headers: {
        Authorization: `Bearer ${createToken(userId)}`,
      },
    }
  );

  const data = await response.json();

  assert.equal(response.status, 403);
  assert.equal(data.message, "Admin access required");
});
