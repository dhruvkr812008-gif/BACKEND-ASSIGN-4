const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { io: createClient } = require('socket.io-client');

const {
  setupTestDatabase,
  clearTestDatabase,
  teardownTestDatabase,
  startTestServer,
} = require('./testHelper');
const { createApp } = require('../src/app');
const { initializeSocketServer } = require('../src/socket/chatSocket');
const { EVENTS, appEvents } = require('../src/events/appEvents');

async function createAndLogin(baseUrl, username, email) {
  await request(baseUrl)
    .post('/api/auth/signup')
    .send({ username, email, password: 'Password123!' });

  const loginRes = await request(baseUrl)
    .post('/api/auth/login')
    .send({ email, password: 'Password123!' });

  return loginRes.body.data;
}

function connectSocket(baseUrl, token) {
  return new Promise((resolve, reject) => {
    const socket = createClient(baseUrl, {
      auth: token ? { token } : undefined,
      transports: ['websocket'],
      reconnection: false,
    });

    socket.once('connect', () => resolve(socket));
    socket.once('connect_error', (err) => {
      socket.close();
      reject(err);
    });
  });
}

describe('Real-Time Socket.IO Chat & Event-Driven Architecture', () => {
  let server;

  before(async () => {
    await setupTestDatabase();
    server = await startTestServer(createApp, initializeSocketServer);
  });

  beforeEach(async () => {
    await clearTestDatabase();
    appEvents.clearActivity();
  });

  after(async () => {
    if (server) {
      await server.close();
    }
    await teardownTestDatabase();
  });

  it('rejects unauthenticated or invalid-token Socket.IO connections', async () => {
    await assert.rejects(() => connectSocket(server.baseUrl, ''), /missing|failed/i);
    await assert.rejects(() => connectSocket(server.baseUrl, 'bad.jwt.token'), /invalid|failed/i);
  });

  it('connects authenticated users, exchanges real-time messages, persists chat history, and emits lifecycle events', async () => {
    const alice = await createAndLogin(server.baseUrl, 'alice_chat', 'alice.chat@example.com');
    const bob = await createAndLogin(server.baseUrl, 'bob_chat', 'bob.chat@example.com');

    const socketA = await connectSocket(server.baseUrl, alice.token);
    const socketB = await connectSocket(server.baseUrl, bob.token);

    try {
      const receivedPromise = new Promise((resolve) => {
        socketB.once('receive_message', resolve);
      });

      const ack = await new Promise((resolve) => {
        socketA.emit('send_message', { content: 'Hello Bob, real-time check!', room: 'general' }, resolve);
      });

      assert.equal(ack.success, true);
      assert.equal(ack.data.content, 'Hello Bob, real-time check!');
      assert.equal(ack.data.sender.username, 'alice_chat');
      assert.equal(ack.data.sender.id, alice.user.id);

      const receivedByBob = await receivedPromise;
      assert.equal(receivedByBob.content, 'Hello Bob, real-time check!');
      assert.equal(receivedByBob.sender.username, 'alice_chat');

      // Empty message triggers validation error ack without crashing
      const badMsgAck = await new Promise((resolve) => {
        socketA.emit('send_message', { content: '   ', room: 'general' }, resolve);
      });
      assert.equal(badMsgAck.success, false);
      assert.equal(badMsgAck.error.code, 'VALIDATION_ERROR');

      // Persisted chat messages can be retrieved via authenticated REST endpoint
      const historyRes = await request(server.baseUrl)
        .get('/api/chat/messages?room=general')
        .set('Authorization', `Bearer ${bob.token}`);
      assert.equal(historyRes.status, 200);
      assert.equal(historyRes.body.count, 1);
      assert.equal(historyRes.body.data.messages[0].content, 'Hello Bob, real-time check!');
      assert.equal(historyRes.body.data.messages[0].sender.username, 'alice_chat');
    } finally {
      const disconnectPromise = new Promise((resolve) => {
        appEvents.once(EVENTS.USER_DISCONNECTED, resolve);
      });
      socketA.disconnect();
      socketB.disconnect();
      await disconnectPromise;
    }

    const recentEvents = appEvents.getRecentActivity();
    assert.ok(recentEvents.some((e) => e.event === EVENTS.USER_LOGGED_IN));
    assert.ok(recentEvents.some((e) => e.event === EVENTS.USER_CONNECTED));
    assert.ok(recentEvents.some((e) => e.event === EVENTS.MESSAGE_SENT));
    assert.ok(recentEvents.some((e) => e.event === EVENTS.USER_DISCONNECTED));
  });
});
