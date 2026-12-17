const request = require('supertest');
const app = require('../src/app');
const { User } = require('../src/models/User');
const { Bug } = require('../src/models/Bug');
const { Activity } = require('../src/models/Activity');
const { startTestDB, clearTestDB, stopTestDB } = require('./setup/testDb');

const signInAs = async (email, password = 'Password123!') => {
  const agent = request.agent(app);
  await agent.post('/api/auth/login').send({ email, password });
  return agent;
};

describe('Bug Lifecycle, Atomic IDs, Transitions & Soft Deletion', () => {
  let admin;
  let dev;
  let tester;
  let outsider;
  let projectId;

  beforeAll(async () => {
    await startTestDB();
  }, 60000);

  beforeEach(async () => {
    admin = await User.create({
      name: 'Admin Lead',
      email: 'admin@traceloop.dev',
      password: 'Password123!',
      role: 'Admin',
    });
    dev = await User.create({
      name: 'Backend Dev',
      email: 'dev@traceloop.dev',
      password: 'Password123!',
      role: 'Developer',
    });
    tester = await User.create({
      name: 'QA Tester',
      email: 'qa@traceloop.dev',
      password: 'Password123!',
      role: 'Tester',
    });
    outsider = await User.create({
      name: 'Other User',
      email: 'other@traceloop.dev',
      password: 'Password123!',
      role: 'Developer',
    });

    const adminAgent = await signInAs(admin.email);
    const projRes = await adminAgent.post('/api/projects').send({
      name: 'Payment Gateway',
      description: 'Payment processing service',
      key: 'PAY',
      memberIds: [dev._id.toString(), tester._id.toString()],
    });
    projectId = projRes.body.data.project._id;
  });

  afterEach(async () => {
    await clearTestDB();
  });

  afterAll(async () => {
    await stopTestDB();
  });

  it('generates unique atomic sequential bugKeys under concurrent creation', async () => {
    const testerAgent = await signInAs(tester.email);

    const payloads = [1, 2, 3, 4].map((n) => ({
      projectId,
      title: `Concurrent bug report #${n}`,
      description: `Detailed description for concurrent bug report number ${n}`,
      severity: n === 1 ? 'Critical' : 'Medium',
      priority: n === 1 ? 'Urgent' : 'Normal',
      stepsToReproduce: `Step 1 reproduce #${n}`,
      expectedResult: 'Should succeed',
      actualResult: 'Fails intermittently',
    }));

    const responses = await Promise.all(
      payloads.map((body) => testerAgent.post('/api/bugs').send(body))
    );

    responses.forEach((res) => expect(res.status).toBe(201));

    const keys = responses.map((r) => r.body.data.bug.bugKey).sort();
    expect(keys).toEqual(['PAY-001', 'PAY-002', 'PAY-003', 'PAY-004']);
  });

  it('blocks non-members from reading or creating project bugs', async () => {
    const outsiderAgent = await signInAs(outsider.email);
    const res = await outsiderAgent.post('/api/bugs').send({
      projectId,
      title: 'Unauthorized bug report',
      description: 'Outsider trying to post into private project',
      stepsToReproduce: 'Attempt post',
      expectedResult: 'Rejected',
      actualResult: 'Testing',
    });

    expect(res.status).toBe(403);
  });

  it('enforces assignment rules, status workflow, and mandatory resolution summaries', async () => {
    const testerAgent = await signInAs(tester.email);
    const devAgent = await signInAs(dev.email);

    const createRes = await testerAgent.post('/api/bugs').send({
      projectId,
      title: 'Webhook signature mismatch',
      description: 'HMAC verification fails when payload contains unicode characters',
      severity: 'High',
      priority: 'High',
      stepsToReproduce: 'Send webhook with emoji in customer name',
      expectedResult: 'Signature validates cleanly',
      actualResult: 'Returns 401 Invalid signature',
    });
    const bugId = createRes.body.data.bug._id;

    // Tester cannot assign bugs
    const testerAssign = await testerAgent
      .patch(`/api/bugs/${bugId}/assign`)
      .send({ assigneeId: dev._id.toString() });
    expect(testerAssign.status).toBe(403);

    // Developer can assign to project member
    const devAssign = await devAgent
      .patch(`/api/bugs/${bugId}/assign`)
      .send({ assigneeId: dev._id.toString() });
    expect(devAssign.status).toBe(200);
    expect(devAssign.body.data.bug.assignee._id).toBe(dev._id.toString());

    // Tester cannot move to In Progress
    const testerStatus = await testerAgent
      .patch(`/api/bugs/${bugId}/status`)
      .send({ status: 'In Progress' });
    expect(testerStatus.status).toBe(403);

    // Developer moves Open -> In Progress -> Resolved (requires summary)
    const inProgRes = await devAgent
      .patch(`/api/bugs/${bugId}/status`)
      .send({ status: 'In Progress' });
    expect(inProgRes.status).toBe(200);

    const missingResolution = await devAgent
      .patch(`/api/bugs/${bugId}/status`)
      .send({ status: 'Resolved' });
    expect(missingResolution.status).toBe(400);

    const resolvedRes = await devAgent.patch(`/api/bugs/${bugId}/status`).send({
      status: 'Resolved',
      resolutionSummary: 'Computed HMAC over raw UTF-8 buffer instead of parsed JSON string.',
    });
    expect(resolvedRes.status).toBe(200);
    expect(resolvedRes.body.data.bug.status).toBe('Resolved');
    expect(resolvedRes.body.data.bug.resolvedAt).toBeTruthy();

    // Tester can reopen a resolved bug
    const reopenRes = await testerAgent
      .patch(`/api/bugs/${bugId}/status`)
      .send({ status: 'Reopened' });
    expect(reopenRes.status).toBe(200);
    expect(reopenRes.body.data.bug.resolvedAt).toBeNull();
  });

  it('soft-deletes bugs and preserves audit history', async () => {
    const testerAgent = await signInAs(tester.email);
    const createRes = await testerAgent.post('/api/bugs').send({
      projectId,
      title: 'Accidental duplicate test ticket',
      description: 'Created during manual verification and should be soft-deleted',
      stepsToReproduce: 'Open form and submit',
      expectedResult: 'Works',
      actualResult: 'Duplicate entry',
    });
    const bugId = createRes.body.data.bug._id;

    const delRes = await testerAgent.delete(`/api/bugs/${bugId}`);
    expect(delRes.status).toBe(200);

    const getRes = await testerAgent.get(`/api/bugs/${bugId}`);
    expect(getRes.status).toBe(404);

    const listRes = await testerAgent.get('/api/bugs');
    expect(listRes.body.data.bugs).toHaveLength(0);

    const rawDoc = await Bug.findById(bugId);
    expect(rawDoc.isDeleted).toBe(true);

    const deletedActivity = await Activity.findOne({ bug: bugId, actionType: 'BUG_DELETED' });
    expect(deletedActivity).toBeTruthy();
  });
});
