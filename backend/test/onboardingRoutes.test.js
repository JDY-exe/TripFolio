
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { test } from 'node:test';
import express from 'express';
import jwt from 'jsonwebtoken';

import User from '../models/User.js';
import userRoutes from '../routes/userRoutes.js';

const JWT_SECRET = 'test-secret';

async function createTestServer(t) {
    const previousSecret = process.env.JWT_SECRET;
    process.env.JWT_SECRET = JWT_SECRET;

    const app = express();
    app.use(express.json());
    app.use('/users', userRoutes);

    const server = createServer(app);

    await new Promise((resolve) => server.listen(0, resolve));

    const address = server.address();
    const baseUrl = `http://127.0.0.1:${address.port}/users`;

    t.after(async () => {
        await new Promise((resolve, reject) => {
            server.close((error) => {
                if (error) reject(error);
                else resolve();
            });
        });

        if (previousSecret === undefined) {
            delete process.env.JWT_SECRET;
        } else {
            process.env.JWT_SECRET = previousSecret;
        }
    });

    function createToken(userId = 'user123') {
        return jwt.sign({ id: userId }, JWT_SECRET);
    }

    return { baseUrl, createToken };
}

function mockQuery(value) {
    return {
        select() {
            return this;
        },
        then(resolve, reject) {
            return Promise.resolve(value).then(resolve, reject);
        },
    };
}

// GET /onboarding

test('GET /onboarding returns the user onboarding status', async (t) => {
    const { baseUrl, createToken } = await createTestServer(t);

    t.mock.method(User, 'findById', () =>
        mockQuery({ onboardingStatus: 5 })
    );

    const response = await fetch(`${baseUrl}/onboarding`, {
        headers: {
            Authorization: `Bearer ${createToken()}`,
        },
    });

    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
        status: 5,
    });
});

test('GET /onboarding defaults status to 0 when onboardingStatus is null', async (t) => {
    const { baseUrl, createToken } = await createTestServer(t);

    t.mock.method(User, 'findById', () =>
        mockQuery({ onboardingStatus: null })
    );

    const response = await fetch(`${baseUrl}/onboarding`, {
        headers: {
            Authorization: `Bearer ${createToken()}`,
        },
    });

    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
        status: 0,
    });
});

test('GET /onboarding returns 404 when user does not exist', async (t) => {
    const { baseUrl, createToken } = await createTestServer(t);

    t.mock.method(User, 'findById', () => mockQuery(null));

    const response = await fetch(`${baseUrl}/onboarding`, {
        headers: {
            Authorization: `Bearer ${createToken()}`,
        },
    });

    assert.equal(response.status, 404);
    assert.deepEqual(await response.json(), {
        message: 'User not found',
    });
});

test('GET /onboarding returns 401 without authentication', async (t) => {
    const { baseUrl } = await createTestServer(t);

    const response = await fetch(`${baseUrl}/onboarding`);

    assert.equal(response.status, 401);
});

// GET /onboarding?mask=

test('GET /onboarding with mask returns completed true when all requested bits are set', async (t) => {
    const { baseUrl, createToken } = await createTestServer(t);

    t.mock.method(User, 'findById', () =>
        mockQuery({ onboardingStatus: 7 })
    );

    const response = await fetch(`${baseUrl}/onboarding?mask=3`, {
        headers: {
            Authorization: `Bearer ${createToken()}`,
        },
    });

    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
        status: 7,
        mask: 3,
        completed: true,
    });
});

test('GET /onboarding with mask returns completed false when requested bits are missing', async (t) => {
    const { baseUrl, createToken } = await createTestServer(t);

    t.mock.method(User, 'findById', () =>
        mockQuery({ onboardingStatus: 5 })
    );

    const response = await fetch(`${baseUrl}/onboarding?mask=3`, {
        headers: {
            Authorization: `Bearer ${createToken()}`,
        },
    });

    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
        status: 5,
        mask: 3,
        completed: false,
    });
});

test('GET /onboarding with mask rejects zero', async (t) => {
    const { baseUrl, createToken } = await createTestServer(t);

    const response = await fetch(`${baseUrl}/onboarding?mask=0`, {
        headers: {
            Authorization: `Bearer ${createToken()}`,
        },
    });

    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), {
        message: 'Invalid onboarding mask',
    });
});

test('GET /onboarding with mask rejects negative values', async (t) => {
    const { baseUrl, createToken } = await createTestServer(t);

    const response = await fetch(`${baseUrl}/onboarding?mask=-1`, {
        headers: {
            Authorization: `Bearer ${createToken()}`,
        },
    });

    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), {
        message: 'Invalid onboarding mask',
    });
});

test('GET /onboarding with mask rejects non-numeric values', async (t) => {
    const { baseUrl, createToken } = await createTestServer(t);

    const response = await fetch(`${baseUrl}/onboarding?mask=abc`, {
        headers: {
            Authorization: `Bearer ${createToken()}`,
        },
    });

    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), {
        message: 'Invalid onboarding mask',
    });
});

// PATCH /onboarding

test('PATCH /onboarding updates the onboarding status', async (t) => {
    const { baseUrl, createToken } = await createTestServer(t);

    t.mock.method(User, 'findByIdAndUpdate', async () => ({
        onboardingStatus: 3,
    }));

    const response = await fetch(`${baseUrl}/onboarding`, {
        method: 'PATCH',
        headers: {
            Authorization: `Bearer ${createToken()}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({ mask: 3 }),
    });

    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
        status: 3,
    });
});

test('PATCH /onboarding preserves existing bits when adding a new mask', async (t) => {
    const { baseUrl, createToken } = await createTestServer(t);

    let savedStatus = 5;

    t.mock.method(User, 'findByIdAndUpdate', async (_id, update, options) => {
        assert.deepEqual(update, {
            $bit: {
                onboardingStatus: {
                    or: 2,
                },
            },
        });

        assert.deepEqual(options, {
            new: true,
            projection: { onboardingStatus: 1 },
        });

        savedStatus |= update.$bit.onboardingStatus.or;

        return { onboardingStatus: savedStatus };
    });

    const response = await fetch(`${baseUrl}/onboarding`, {
        method: 'PATCH',
        headers: {
            Authorization: `Bearer ${createToken()}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({ mask: 2 }),
    });

    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
        status: 7,
    });
});

test('PATCH /onboarding returns 404 when user does not exist', async (t) => {
    const { baseUrl, createToken } = await createTestServer(t);

    t.mock.method(User, 'findByIdAndUpdate', async () => null);

    const response = await fetch(`${baseUrl}/onboarding`, {
        method: 'PATCH',
        headers: {
            Authorization: `Bearer ${createToken()}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({ mask: 1 }),
    });

    assert.equal(response.status, 404);
    assert.deepEqual(await response.json(), {
        message: 'User not found',
    });
});

test('PATCH /onboarding rejects a missing mask', async (t) => {
    const { baseUrl, createToken } = await createTestServer(t);

    const response = await fetch(`${baseUrl}/onboarding`, {
        method: 'PATCH',
        headers: {
            Authorization: `Bearer ${createToken()}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({}),
    });

    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), {
        message: 'Invalid onboarding mask',
    });
});

test('PATCH /onboarding rejects a zero mask', async (t) => {
    const { baseUrl, createToken } = await createTestServer(t);

    const response = await fetch(`${baseUrl}/onboarding`, {
        method: 'PATCH',
        headers: {
            Authorization: `Bearer ${createToken()}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({ mask: 0 }),
    });

    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), {
        message: 'Invalid onboarding mask',
    });
});

test('PATCH /onboarding rejects a negative mask', async (t) => {
    const { baseUrl, createToken } = await createTestServer(t);

    const response = await fetch(`${baseUrl}/onboarding`, {
        method: 'PATCH',
        headers: {
            Authorization: `Bearer ${createToken()}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({ mask: -1 }),
    });

    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), {
        message: 'Invalid onboarding mask',
    });
});

test('PATCH /onboarding rejects a non-integer mask', async (t) => {
    const { baseUrl, createToken } = await createTestServer(t);

    const response = await fetch(`${baseUrl}/onboarding`, {
        method: 'PATCH',
        headers: {
            Authorization: `Bearer ${createToken()}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({ mask: 1.5 }),
    });

    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), {
        message: 'Invalid onboarding mask',
    });
});

test('PATCH /onboarding returns 401 without authentication', async (t) => {
    const { baseUrl } = await createTestServer(t);

    const response = await fetch(`${baseUrl}/onboarding`, {
        method: 'PATCH',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({ mask: 1 }),
    });

    assert.equal(response.status, 401);
});
