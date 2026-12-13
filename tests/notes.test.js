const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');

const { setupTestDatabase, clearTestDatabase, teardownTestDatabase } = require('./testHelper');
const { createApp } = require('../src/app');
const { EVENTS, appEvents } = require('../src/events/appEvents');

async function createAndLoginUser(app, username, email) {
  await request(app)
    .post('/api/auth/signup')
    .send({ username, email, password: 'Password123!' });

  const loginRes = await request(app)
    .post('/api/auth/login')
    .send({ email, password: 'Password123!' });

  return loginRes.body.data;
}

describe('Secure Notes API & Authorization', () => {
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

  it('rejects unauthenticated requests to all Notes API endpoints', async () => {
    const postRes = await request(app).post('/api/notes').send({ title: 'T', content: 'C' });
    const getRes = await request(app).get('/api/notes');
    const getOneRes = await request(app).get('/api/notes/507f1f77bcf86cd799439011');
    const putRes = await request(app).put('/api/notes/507f1f77bcf86cd799439011').send({ title: 'T', content: 'C' });
    const delRes = await request(app).delete('/api/notes/507f1f77bcf86cd799439011');

    assert.equal(postRes.status, 401);
    assert.equal(getRes.status, 401);
    assert.equal(getOneRes.status, 401);
    assert.equal(putRes.status, 401);
    assert.equal(delRes.status, 401);
  });

  it('validates note title/content and supports full CRUD for the owning user', async () => {
    const { token, user } = await createAndLoginUser(app, 'note_owner', 'owner@example.com');

    const invalidCreate = await request(app)
      .post('/api/notes')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: '   ', content: '' });
    assert.equal(invalidCreate.status, 400);
    assert.equal(invalidCreate.body.error.code, 'VALIDATION_ERROR');

    const createRes = await request(app)
      .post('/api/notes')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Lab 4 Checklist', content: 'Verify JWT and Socket.IO', tags: ['lab4', 'backend'] });
    assert.equal(createRes.status, 201);
    const noteId = createRes.body.data.note.id;
    assert.equal(createRes.body.data.note.owner, user.id);

    const events = appEvents.getRecentActivity();
    assert.ok(events.some((e) => e.event === EVENTS.NOTE_CREATED && e.noteId === noteId));

    const listRes = await request(app)
      .get('/api/notes')
      .set('Authorization', `Bearer ${token}`);
    assert.equal(listRes.status, 200);
    assert.equal(listRes.body.count, 1);

    const getOneRes = await request(app)
      .get(`/api/notes/${noteId}`)
      .set('Authorization', `Bearer ${token}`);
    assert.equal(getOneRes.status, 200);
    assert.equal(getOneRes.body.data.note.title, 'Lab 4 Checklist');

    const patchRes = await request(app)
      .patch(`/api/notes/${noteId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ content: 'Updated secure note content' });
    assert.equal(patchRes.status, 200);
    assert.equal(patchRes.body.data.note.content, 'Updated secure note content');

    const putRes = await request(app)
      .put(`/api/notes/${noteId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Final Title', content: 'Final Content' });
    assert.equal(putRes.status, 200);
    assert.equal(putRes.body.data.note.title, 'Final Title');

    const delRes = await request(app)
      .delete(`/api/notes/${noteId}`)
      .set('Authorization', `Bearer ${token}`);
    assert.equal(delRes.status, 200);

    const afterDelRes = await request(app)
      .get(`/api/notes/${noteId}`)
      .set('Authorization', `Bearer ${token}`);
    assert.equal(afterDelRes.status, 404);
  });

  it('prevents users from accessing or modifying another user’s notes (403 Forbidden)', async () => {
    const userA = await createAndLoginUser(app, 'user_alpha', 'alpha@example.com');
    const userB = await createAndLoginUser(app, 'user_beta', 'beta@example.com');

    const created = await request(app)
      .post('/api/notes')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ title: 'Private Alpha Note', content: 'Top secret' });
    const alphaNoteId = created.body.data.note.id;

    // User B listing notes should not see User A's note
    const listB = await request(app)
      .get('/api/notes')
      .set('Authorization', `Bearer ${userB.token}`);
    assert.equal(listB.status, 200);
    assert.equal(listB.body.count, 0);

    // User B trying to read/update/delete User A's note must get 403 Forbidden
    const getB = await request(app)
      .get(`/api/notes/${alphaNoteId}`)
      .set('Authorization', `Bearer ${userB.token}`);
    assert.equal(getB.status, 403);

    const putB = await request(app)
      .put(`/api/notes/${alphaNoteId}`)
      .set('Authorization', `Bearer ${userB.token}`)
      .send({ title: 'Hijacked', content: 'Hijacked' });
    assert.equal(putB.status, 403);

    const delB = await request(app)
      .delete(`/api/notes/${alphaNoteId}`)
      .set('Authorization', `Bearer ${userB.token}`);
    assert.equal(delB.status, 403);

    // Invalid ID format returns 400
    const badIdRes = await request(app)
      .get('/api/notes/not-a-valid-object-id')
      .set('Authorization', `Bearer ${userA.token}`);
    assert.equal(badIdRes.status, 400);
  });
});
