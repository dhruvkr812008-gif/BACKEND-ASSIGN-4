const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const jwt = require('jsonwebtoken');

const { setupTestDatabase, clearTestDatabase, teardownTestDatabase } = require('./testHelper');
const { createApp } = require('../src/app');
const User = require('../src/models/User');
const { EVENTS, appEvents } = require('../src/events/appEvents');

describe('Authentication, JWT & Protected Routes', () => {
  let app;

  before(async () => {
    await setupTestDatabase();
    app = createApp();
  });

  beforeEach(async () => {
    await clearTestDatabase();
    appEvents.clearActivity();
  });

  after(async () => {
    await teardownTestDatabase();
  });

  it('registers a user, hashes password in MongoDB, and hides password from API response', async () => {
    const res = await request(app)
      .post('/api/auth/signup')
      .send({
        username: 'alice_dev',
        email: 'Alice@Example.com',
        password: 'Password123!',
      });

    assert.equal(res.status, 201);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.user.username, 'alice_dev');
    assert.equal(res.body.data.user.email, 'alice@example.com');
    assert.equal(res.body.data.user.password, undefined);

    const savedUser = await User.findOne({ email: 'alice@example.com' }).select('+password');
    assert.ok(savedUser);
    assert.notEqual(savedUser.password, 'Password123!');
    assert.ok(savedUser.password.startsWith('$2'));
  });

  it('validates signup input and rejects duplicate email or username with 409', async () => {
    const badRes = await request(app)
      .post('/api/auth/signup')
      .send({ username: 'a', email: 'not-an-email', password: '123' });

    assert.equal(badRes.status, 400);
    assert.equal(badRes.body.error.code, 'VALIDATION_ERROR');
    assert.ok(badRes.body.error.details.length >= 3);

    await request(app)
      .post('/api/auth/signup')
      .send({ username: 'bob_user', email: 'bob@example.com', password: 'Password123!' });

    const dupEmailRes = await request(app)
      .post('/api/auth/signup')
      .send({ username: 'bob_other', email: 'bob@example.com', password: 'Password123!' });
    assert.equal(dupEmailRes.status, 409);

    const dupUsernameRes = await request(app)
      .post('/api/auth/signup')
      .send({ username: 'bob_user', email: 'bob2@example.com', password: 'Password123!' });
    assert.equal(dupUsernameRes.status, 409);
  });

  it('logs in valid user, returns JWT payload, emits USER_LOGGED_IN, and rejects invalid credentials', async () => {
    await request(app)
      .post('/api/auth/signup')
      .send({ username: 'charlie', email: 'charlie@example.com', password: 'SecretPassword1' });

    const badPassRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'charlie@example.com', password: 'WrongPassword' });
    assert.equal(badPassRes.status, 401);

    const unknownUserRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'nobody@example.com', password: 'SecretPassword1' });
    assert.equal(unknownUserRes.status, 401);

    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'charlie@example.com', password: 'SecretPassword1' });

    assert.equal(loginRes.status, 200);
    assert.equal(loginRes.body.success, true);
    assert.ok(loginRes.body.data.token);
    assert.equal(loginRes.body.data.user.password, undefined);

    const decoded = jwt.verify(loginRes.body.data.token, process.env.JWT_SECRET);
    assert.equal(decoded.username, 'charlie');
    assert.equal(decoded.email, 'charlie@example.com');
    assert.equal(decoded.sub, loginRes.body.data.user.id);

    const events = appEvents.getRecentActivity();
    assert.ok(events.some((e) => e.event === EVENTS.USER_LOGGED_IN && e.username === 'charlie'));
  });

  it('enforces JWT authentication and handles missing, invalid, expired tokens, and role checks', async () => {
    await request(app)
      .post('/api/auth/signup')
      .send({ username: 'diana', email: 'diana@example.com', password: 'Password123!' });

    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'diana@example.com', password: 'Password123!' });
    const { token, user } = loginRes.body.data;

    // Missing token
    const missingRes = await request(app).get('/api/protected/dashboard');
    assert.equal(missingRes.status, 401);
    assert.equal(missingRes.body.error.code, 'TOKEN_MISSING');

    // Invalid token
    const invalidRes = await request(app)
      .get('/api/protected/dashboard')
      .set('Authorization', 'Bearer invalid.jwt.token');
    assert.equal(invalidRes.status, 401);
    assert.equal(invalidRes.body.error.code, 'TOKEN_INVALID');

    // Expired token
    const expiredToken = jwt.sign(
      { sub: user.id, username: user.username, email: user.email, role: 'user' },
      process.env.JWT_SECRET,
      { expiresIn: -10 }
    );
    const expiredRes = await request(app)
      .get('/api/protected/dashboard')
      .set('Authorization', `Bearer ${expiredToken}`);
    assert.equal(expiredRes.status, 401);
    assert.equal(expiredRes.body.error.code, 'TOKEN_EXPIRED');

    // Valid token accesses /me and /protected/dashboard
    const meRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);
    assert.equal(meRes.status, 200);
    assert.equal(meRes.body.data.user.username, 'diana');

    const dashRes = await request(app)
      .get('/api/protected/dashboard')
      .set('Authorization', `Bearer ${token}`);
    assert.equal(dashRes.status, 200);

    // Non-admin user receives 403 Forbidden on admin route
    const adminRes = await request(app)
      .get('/api/protected/admin')
      .set('Authorization', `Bearer ${token}`);
    assert.equal(adminRes.status, 403);
    assert.equal(adminRes.body.error.code, 'FORBIDDEN');
  });
});
