// API tests (TC-01, 02, 05, 07, 12 to 18) against an in-memory MongoDB.
// Outgoing HTTP is mocked, so these do not depend on the internet.
const mongoose = require('mongoose');
const supertest = require('supertest');
const { MongoMemoryServer } = require('mongodb-memory-server');

jest.mock('axios', () => jest.fn());
jest.mock('../src/services/urlGuard', () => {
  const actual = jest.requireActual('../src/services/urlGuard');
  return { ...actual, assertSafeHost: jest.fn().mockResolvedValue([{ address: '93.184.216.34' }]) };
});

const axiosMock = require('axios');
let app;
let mongod;
let request;
let token;

function mockTarget(status, obj, headers = { 'content-type': 'application/json' }) {
  axiosMock.mockImplementation(async () => ({
    status,
    statusText: '',
    headers,
    data: Buffer.from(JSON.stringify(obj)),
  }));
}

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  process.env.MONGO_URI = mongod.getUri('reqflow-test');
  process.env.JWT_SECRET = 'test-secret';
  process.env.NODE_ENV = 'test';
  const { connectDB } = require('../src/config/db');
  await connectDB();
  app = require('../src/app');
  request = supertest(app);
}, 180000); // first run downloads the in-memory MongoDB binary

afterAll(async () => {
  await mongoose.disconnect();
  await mongod?.stop();
});

beforeEach(async () => {
  await Promise.all(
    Object.values(mongoose.connection.models).map((M) => M.deleteMany({}))
  );
  axiosMock.mockReset();
});

async function newUser(email = 'dev@example.com') {
  const res = await request.post('/api/auth/register')
    .send({ name: 'Dev User', email, password: 'strongpass123' });
  return res.body.data.token;
}

describe('health + auth (TC-12, TC-13)', () => {
  test('GET /api/health returns 200 with db up', async () => {
    const res = await request.get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.db).toBe('up');
  });

  test('register then login returns token', async () => {
    const r1 = await request.post('/api/auth/register')
      .send({ name: 'Dev User', email: 'a@b.com', password: 'strongpass123' });
    expect(r1.status).toBe(201);
    expect(r1.body.data.token).toBeTruthy();
    expect(r1.body.data.user.passwordHash).toBeUndefined();

    const r2 = await request.post('/api/auth/login')
      .send({ email: 'a@b.com', password: 'strongpass123' });
    expect(r2.status).toBe(200);

    const dup = await request.post('/api/auth/register')
      .send({ name: 'Dev User', email: 'a@b.com', password: 'strongpass123' });
    expect(dup.status).toBe(409);

    const bad = await request.post('/api/auth/login').send({ email: 'a@b.com', password: 'wrongpass123' });
    expect(bad.status).toBe(401);
  });

  test('protected route without token -> 401', async () => {
    const res = await request.get('/api/collections');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });
});

describe('execute (TC-01, TC-02, TC-05, TC-07, TC-17)', () => {
  beforeEach(async () => { token = await newUser(); });

  const auth = () => ({ Authorization: `Bearer ${token}` });

  test('GET returns payload and timing, history recorded', async () => {
    mockTarget(200, { ok: true });
    const res = await request.post('/api/execute').set(auth())
      .send({ method: 'GET', url: 'https://example.com/api' });
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe(200);
    expect(res.body.data.body).toEqual({ ok: true });
    expect(typeof res.body.data.timeMs).toBe('number');

    const hist = await request.get('/api/history').set(auth());
    expect(hist.body.data.total).toBe(1);
    expect(hist.body.data.items[0].status).toBe(200);
  });

  test('POST with JSON body works and status shown (TC-02)', async () => {
    mockTarget(201, { id: 101, title: 'hello' });
    const res = await request.post('/api/execute').set(auth()).send({
      method: 'POST',
      url: 'https://example.com/posts',
      headers: { 'Content-Type': 'application/json' },
      body: { title: 'hello' },
    });
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe(201);
  });

  test('bad scheme -> 400 INVALID_URL, no outgoing call (TC-05)', async () => {
    const res = await request.post('/api/execute').set(auth())
      .send({ method: 'GET', url: 'ftp://example.com' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_URL');
    expect(axiosMock).not.toHaveBeenCalled();
  });

  test('string body -> 400 INVALID_JSON (TC-07)', async () => {
    const res = await request.post('/api/execute').set(auth())
      .send({ method: 'POST', url: 'https://example.com/x', body: '{bad' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_JSON');
  });
});

describe('collections and saved requests (TC-14, TC-15, TC-16)', () => {
  beforeEach(async () => { token = await newUser(); });
  const auth = () => ({ Authorization: `Bearer ${token}` });

  test('create, list, cascade delete', async () => {
    const created = await request.post('/api/collections').set(auth())
      .send({ name: 'Demo API', description: 'tests' });
    expect(created.status).toBe(201);

    const dup = await request.post('/api/collections').set(auth()).send({ name: 'Demo API' });
    expect(dup.status).toBe(409);

    const saved = await request.post(`/api/collections/${created.body.data.collection._id}/requests`)
      .set(auth()).send({ name: 'Get root', method: 'GET', url: 'https://example.com' });
    expect(saved.status).toBe(201);

    const del = await request.delete(`/api/collections/${created.body.data.collection._id}`).set(auth());
    expect(del.status).toBe(200);
    const orphan = await request.get('/api/history').set(auth()); // any 200 keeps server healthy
    expect(orphan.status).toBe(200);

    const Saved = mongoose.model('Request');
    expect(await Saved.countDocuments()).toBe(0); // cascade
  });

  test('other user cannot touch my collection (TC-15)', async () => {
    const created = await request.post('/api/collections').set(auth()).send({ name: 'Mine' });
    const tokenB = await newUser('other@example.com');
    const res = await request.delete(`/api/collections/${created.body.data.collection._id}`)
      .set({ Authorization: `Bearer ${tokenB}` });
    expect(res.status).toBe(403);
  });

  test('save then edit a request, edited URL returns on reload (TC-16)', async () => {
    const col = await request.post('/api/collections').set(auth()).send({ name: 'Edits' });
    const colId = col.body.data.collection._id;
    const saved = await request.post(`/api/collections/${colId}/requests`).set(auth())
      .send({ name: 'R1', method: 'GET', url: 'https://example.com/v1' });
    const reqId = saved.body.data.request._id;

    const upd = await request.put(`/api/requests/${reqId}`).set(auth())
      .send({ url: 'https://example.com/v2' });
    expect(upd.body.data.request.url).toBe('https://example.com/v2');

    const list = await request.get(`/api/collections/${colId}/requests`).set(auth());
    expect(list.body.data.items[0].url).toBe('https://example.com/v2');
  });
});

describe('history (TC-17, TC-18)', () => {
  beforeEach(async () => { token = await newUser(); });
  const auth = () => ({ Authorization: `Bearer ${token}` });

  test('replay creates a new entry, delete removes one', async () => {
    mockTarget(200, { v: 1 });
    await request.post('/api/execute').set(auth())
      .send({ method: 'GET', url: 'https://example.com/a' });
    const list1 = await request.get('/api/history').set(auth());
    const id = list1.body.data.items[0]._id;

    mockTarget(200, { v: 2 });
    const replay = await request.post(`/api/history/${id}/replay`).set(auth());
    expect(replay.status).toBe(200);
    const list2 = await request.get('/api/history').set(auth());
    expect(list2.body.data.total).toBe(2);

    const del = await request.delete(`/api/history/${id}`).set(auth());
    expect(del.status).toBe(200);
    const list3 = await request.get('/api/history').set(auth());
    expect(list3.body.data.total).toBe(1);
  });

  test('clear all needs confirm header', async () => {
    mockTarget(200, {});
    await request.post('/api/execute').set(auth()).send({ method: 'GET', url: 'https://example.com/b' });
    const no = await request.delete('/api/history').set(auth());
    expect(no.status).toBe(400);
    const yes = await request.delete('/api/history').set({ ...auth(), 'X-Confirm': 'yes' });
    expect(yes.status).toBe(200);
    expect(yes.body.data.deleted).toBe(1);
  });
});
