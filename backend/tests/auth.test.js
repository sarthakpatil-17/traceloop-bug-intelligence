const request = require('supertest');
const app = require('../src/app');
const { User } = require('../src/models/User');
const { startTestDB, clearTestDB, stopTestDB } = require('./setup/testDb');

describe('Authentication & Profile APIs', () => {
  beforeAll(async () => {
    await startTestDB();
  }, 60000);

  afterEach(async () => {
    delete process.env.ENABLE_RATE_LIMIT_TEST;
    await clearTestDB();
  });

  afterAll(async () => {
    await stopTestDB();
  });

  it('registers a Tester account, sets HttpOnly cookie, and hides password', async () => {
    const agent = request.agent(app);
    const res = await agent.post('/api/auth/register').send({
      name: 'Rohan QA',
      email: 'rohan@traceloop.dev',
      password: 'Password123!',
      role: 'Tester',
    });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user.email).toBe('rohan@traceloop.dev');
    expect(res.body.data.user.role).toBe('Tester');
    expect(res.body.data.user.password).toBeUndefined();

    const cookies = res.headers['set-cookie'] || [];
    expect(cookies.some((c) => c.includes('traceloop_token=') && c.includes('HttpOnly'))).toBe(true);

    const meRes = await agent.get('/api/auth/me');
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.email).toBe('rohan@traceloop.dev');
  });

  it('prevents public self-registration as Admin', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Sneaky User',
      email: 'sneaky@traceloop.dev',
      password: 'Password123!',
      role: 'Admin',
    });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  it('rejects duplicate email registration with 409', async () => {
    await User.create({
      name: 'Existing User',
      email: 'dup@traceloop.dev',
      password: 'Password123!',
      role: 'Developer',
    });

    const res = await request(app).post('/api/auth/register').send({
      name: 'Duplicate User',
      email: 'dup@traceloop.dev',
      password: 'Password123!',
      role: 'Tester',
    });

    expect(res.status).toBe(409);
    expect(res.body.success).toBe(false);
  });

  it('logs in with valid credentials, updates profile, and clears cookie on logout', async () => {
    await User.create({
      name: 'Priya Dev',
      email: 'priya@traceloop.dev',
      password: 'Password123!',
      role: 'Developer',
    });

    const agent = request.agent(app);
    const loginRes = await agent.post('/api/auth/login').send({
      email: 'priya@traceloop.dev',
      password: 'Password123!',
    });

    expect(loginRes.status).toBe(200);
    expect(loginRes.body.data.user.role).toBe('Developer');

    const updateRes = await agent.put('/api/auth/me').send({
      name: 'Priya Nair',
      jobTitle: 'Backend Engineer',
    });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.user.name).toBe('Priya Nair');
    expect(updateRes.body.data.user.jobTitle).toBe('Backend Engineer');

    const logoutRes = await agent.post('/api/auth/logout');
    expect(logoutRes.status).toBe(200);

    const meAfterLogout = await agent.get('/api/auth/me');
    expect(meAfterLogout.status).toBe(401);
  });

  it('rejects invalid password with 401 and blocks unauthenticated protected routes', async () => {
    await User.create({
      name: 'Priya Dev',
      email: 'priya@traceloop.dev',
      password: 'Password123!',
      role: 'Developer',
    });

    const badLogin = await request(app).post('/api/auth/login').send({
      email: 'priya@traceloop.dev',
      password: 'WrongPassword!',
    });
    expect(badLogin.status).toBe(401);

    const unauthRes = await request(app).get('/api/projects');
    expect(unauthRes.status).toBe(401);
  });

  it('enforces rate limiting on auth endpoints when enabled', async () => {
    process.env.ENABLE_RATE_LIMIT_TEST = 'true';

    let hit429 = false;
    for (let i = 0; i < 25; i += 1) {
      const res = await request(app).post('/api/auth/login').send({
        email: 'nobody@traceloop.dev',
        password: 'Password123!',
      });
      if (res.status === 429) {
        hit429 = true;
        break;
      }
    }

    expect(hit429).toBe(true);
  });
});
