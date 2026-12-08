
const assert = require("node:assert/strict");
const { createServer } = require("node:http");
const test = require("node:test");
const express = require("express");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const bcrypt = require("bcrypt");

const User = require("../models/User");
const userRoutes = require("../routes/userRoutes");

test("a user can change their password with the correct current password", async (t) => {
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = "change-password-test-secret";

  const originalFindById = User.findById;

  const userId = new mongoose.Types.ObjectId().toString();

  let saveCalls = 0;
  let compareCalls = 0;
  let hashCalls = 0;

  const user = {
    _id: userId,
    password: "old-hashed-password",

    async save() {
      saveCalls++;
    },
  };

  // Mock user lookup.
  User.findById = async (id) => {
    return String(id) === userId ? user : null;
  };

  // Mock password comparison.
  t.mock.method(bcrypt, "compare", async (plainPassword, hashedPassword) => {
    compareCalls++;

    assert.equal(plainPassword, "old-password");
    assert.equal(hashedPassword, "old-hashed-password");

    return true;
  });

  // Mock password hashing.
  t.mock.method(bcrypt, "hash", async (password, rounds) => {
    hashCalls++;

    assert.equal(password, "new-password");
    assert.equal(rounds, 12);

    return "new-hashed-password";
  });

  const app = express();
  app.use(express.json());

  app.use("/users", userRoutes);

  const server = createServer(app);

  await new Promise((resolve) => {
    server.listen(0, "127.0.0.1", resolve);
  });

  const token = jwt.sign(
    { id: userId },
    process.env.JWT_SECRET
  );

  t.after(async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));

    User.findById = originalFindById;

    if (previousSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = previousSecret;
    }
  });

  const response = await fetch(
    `http://127.0.0.1:${server.address().port}/users/change-password`,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        currentPassword: "old-password",
        newPassword: "new-password",
      }),
    }
  );

  const data = await response.json();

  assert.equal(response.status, 200);
  assert.equal(data.message, "Password updated successfully");

  // Verify the password was updated.
  assert.equal(user.password, "new-hashed-password");

  // Verify the expected operations occurred.
  assert.equal(compareCalls, 1);
  assert.equal(hashCalls, 1);
  assert.equal(saveCalls, 1);
});
