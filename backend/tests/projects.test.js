const request = require('supertest');
const app = require('../src/app');
const { User } = require('../src/models/User');
const { Bug } = require('../src/models/Bug');
const { startTestDB, clearTestDB, stopTestDB } = require('./setup/testDb');

const signInAs = async (email, password = 'Password123!') => {
  const agent = request.agent(app);
  await agent.post('/api/auth/login').send({ email, password });
  return agent;
};

describe('Projects & Resource-Level Authorization APIs', () => {
  let admin;
  let dev;
  let outsider;

  beforeAll(async () => {
    await startTestDB();
  }, 60000);

  beforeEach(async () => {
    admin = await User.create({
      name: 'Admin User',
      email: 'admin@traceloop.dev',
      password: 'Password123!',
      role: 'Admin',
    });
    dev = await User.create({
      name: 'Dev Member',
      email: 'dev@traceloop.dev',
      password: 'Password123!',
      role: 'Developer',
    });
    outsider = await User.create({
      name: 'Outsider Tester',
      email: 'outsider@traceloop.dev',
      password: 'Password123!',
      role: 'Tester',
    });
  });

  afterEach(async () => {
    await clearTestDB();
  });

  afterAll(async () => {
    await stopTestDB();
  });

  it('allows Admin to create project, rejects duplicate keys, and blocks non-Admin creation', async () => {
    const devAgent = await signInAs(dev.email);
    const forbiddenRes = await devAgent.post('/api/projects').send({
      name: 'Unauthorized Project',
      description: 'Should not succeed for developer',
      key: 'NOPE',
    });
    expect(forbiddenRes.status).toBe(403);

    const adminAgent = await signInAs(admin.email);
    const createRes = await adminAgent.post('/api/projects').send({
      name: 'Payment Gateway',
      description: 'Checkout and settlement microservice',
      key: 'pay',
    });

    expect(createRes.status).toBe(201);
    expect(createRes.body.data.project.key).toBe('PAY');

    const dupRes = await adminAgent.post('/api/projects').send({
      name: 'Another Payment',
      description: 'Duplicate project key should fail',
      key: 'PAY',
    });
    expect(dupRes.status).toBe(409);
  });

  it('enforces project membership on reads and manages members cleanly', async () => {
    const adminAgent = await signInAs(admin.email);
    const createRes = await adminAgent.post('/api/projects').send({
      name: 'Core API',
      description: 'Internal platform REST APIs',
      key: 'CORE',
    });
    const projectId = createRes.body.data.project._id;

    const devAgent = await signInAs(dev.email);
    const deniedBefore = await devAgent.get(`/api/projects/${projectId}`);
    expect(deniedBefore.status).toBe(403);

    const listBefore = await devAgent.get('/api/projects');
    expect(listBefore.status).toBe(200);
    expect(listBefore.body.data.projects).toHaveLength(0);

    const addMemberRes = await adminAgent
      .post(`/api/projects/${projectId}/members`)
      .send({ userId: dev._id.toString() });
    expect(addMemberRes.status).toBe(200);

    const allowedAfter = await devAgent.get(`/api/projects/${projectId}`);
    expect(allowedAfter.status).toBe(200);

    const outsiderAgent = await signInAs(outsider.email);
    const outsiderDenied = await outsiderAgent.get(`/api/projects/${projectId}`);
    expect(outsiderDenied.status).toBe(403);

    const removeRes = await adminAgent.delete(
      `/api/projects/${projectId}/members/${dev._id.toString()}`
    );
    expect(removeRes.status).toBe(200);

    const deniedAgain = await devAgent.get(`/api/projects/${projectId}`);
    expect(deniedAgain.status).toBe(403);
  });

  it('prevents accidental project deletion when active bugs exist, and allows after closing', async () => {
    const adminAgent = await signInAs(admin.email);
    const createRes = await adminAgent.post('/api/projects').send({
      name: 'Billing Engine',
      description: 'Subscription invoicing service',
      key: 'BILL',
    });
    const projectId = createRes.body.data.project._id;

    const bugRes = await adminAgent.post('/api/bugs').send({
      projectId,
      title: 'Invoice fails on leap day',
      description: 'Billing cycle date overflows on Feb 29th calculations',
      stepsToReproduce: 'Set renewal date to Feb 29',
      expectedResult: 'Renews on Feb 28 or Mar 1',
      actualResult: 'Throws RangeError',
    });
    expect(bugRes.status).toBe(201);
    const bugId = bugRes.body.data.bug._id;

    const blockedDelete = await adminAgent.delete(`/api/projects/${projectId}`);
    expect(blockedDelete.status).toBe(409);

    await Bug.findByIdAndUpdate(bugId, { status: 'Closed' });

    const allowedDelete = await adminAgent.delete(`/api/projects/${projectId}`);
    expect(allowedDelete.status).toBe(200);
  });
});
