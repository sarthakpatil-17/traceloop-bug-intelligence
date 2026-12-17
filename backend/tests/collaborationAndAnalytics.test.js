const request = require('supertest');
const app = require('../src/app');
const { User } = require('../src/models/User');
const { startTestDB, clearTestDB, stopTestDB } = require('./setup/testDb');

const signInAs = async (email, password = 'Password123!') => {
  const agent = request.agent(app);
  await agent.post('/api/auth/login').send({ email, password });
  return agent;
};

describe('Comments, Activity Timeline & Analytics Aggregations', () => {
  let admin;
  let dev;
  let tester;
  let projectId;
  let bugId;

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
      name: 'Dev User',
      email: 'dev@traceloop.dev',
      password: 'Password123!',
      role: 'Developer',
    });
    tester = await User.create({
      name: 'Tester User',
      email: 'qa@traceloop.dev',
      password: 'Password123!',
      role: 'Tester',
    });

    const adminAgent = await signInAs(admin.email);
    const projRes = await adminAgent.post('/api/projects').send({
      name: 'Analytics Core',
      description: 'Telemetry and reporting backend',
      key: 'ANL',
      memberIds: [dev._id.toString(), tester._id.toString()],
    });
    projectId = projRes.body.data.project._id;

    const bugRes = await adminAgent.post('/api/bugs').send({
      projectId,
      title: 'Memory spike on aggregation export',
      description: 'Exporting 50k rows buffers entire CSV in memory instead of streaming',
      severity: 'Critical',
      priority: 'Urgent',
      assigneeId: dev._id.toString(),
      stepsToReproduce: 'Click Export CSV on large dataset',
      expectedResult: 'Streams file cleanly',
      actualResult: 'Node heap spikes above 1GB',
    });
    bugId = bugRes.body.data.bug._id;
  });

  afterEach(async () => {
    await clearTestDB();
  });

  afterAll(async () => {
    await stopTestDB();
  });

  it('handles comments with ownership editing and Admin moderation', async () => {
    const testerAgent = await signInAs(tester.email);
    const devAgent = await signInAs(dev.email);
    const adminAgent = await signInAs(admin.email);

    const commentRes = await testerAgent
      .post(`/api/bugs/${bugId}/comments`)
      .send({ content: 'Reproduced on staging with 45k records.' });
    expect(commentRes.status).toBe(201);
    const commentId = commentRes.body.data.comment._id;

    // Another user cannot edit someone else's comment
    const forbiddenEdit = await devAgent
      .put(`/api/comments/${commentId}`)
      .send({ content: 'Hijacked comment' });
    expect(forbiddenEdit.status).toBe(403);

    // Author can edit own comment
    const ownEdit = await testerAgent
      .put(`/api/comments/${commentId}`)
      .send({ content: 'Reproduced on staging with 50k records.' });
    expect(ownEdit.status).toBe(200);
    expect(ownEdit.body.data.comment.isEdited).toBe(true);

    // Non-author developer cannot delete comment
    const forbiddenDel = await devAgent.delete(`/api/comments/${commentId}`);
    expect(forbiddenDel.status).toBe(403);

    // Admin can moderate/delete comment
    const adminDel = await adminAgent.delete(`/api/comments/${commentId}`);
    expect(adminDel.status).toBe(200);
  });

  it('records backend activity timeline and calculates real analytics', async () => {
    const devAgent = await signInAs(dev.email);
    const adminAgent = await signInAs(admin.email);

    await devAgent.post(`/api/bugs/${bugId}/comments`).send({ content: 'Switching to stream pipeline.' });
    await devAgent.patch(`/api/bugs/${bugId}/status`).send({
      status: 'Resolved',
      resolutionSummary: 'Replaced in-memory join with MongoDB cursor stream.',
    });

    const activityRes = await devAgent.get(`/api/bugs/${bugId}/activities`);
    expect(activityRes.status).toBe(200);
    const actionTypes = activityRes.body.data.activities.map((a) => a.actionType);
    expect(actionTypes).toContain('BUG_CREATED');
    expect(actionTypes).toContain('BUG_ASSIGNED');
    expect(actionTypes).toContain('COMMENT_ADDED');
    expect(actionTypes).toContain('BUG_RESOLVED');

    const dashRes = await adminAgent.get('/api/analytics/dashboard');
    expect(dashRes.status).toBe(200);
    expect(dashRes.body.data.summary.totalProjects).toBe(1);
    expect(dashRes.body.data.summary.totalBugs).toBe(1);
    expect(dashRes.body.data.summary.resolvedBugs).toBe(1);
    expect(dashRes.body.data.summary.criticalBugs).toBe(1);
    expect(dashRes.body.data.resolutionStats.resolutionRatePercent).toBe(100);
    expect(dashRes.body.data.resolutionStats.avgResolutionTimeHours).toBeGreaterThanOrEqual(0);

    const bugsAnalyticsRes = await adminAgent.get('/api/analytics/bugs');
    expect(bugsAnalyticsRes.status).toBe(200);
    expect(bugsAnalyticsRes.body.data.developerWorkload).toHaveLength(1);
    expect(bugsAnalyticsRes.body.data.developerWorkload[0].name).toBe('Dev User');
    expect(bugsAnalyticsRes.body.data.developerWorkload[0].resolvedCount).toBe(1);

    const projAnalyticsRes = await adminAgent.get('/api/analytics/projects');
    expect(projAnalyticsRes.status).toBe(200);
    expect(projAnalyticsRes.body.data.projects[0].key).toBe('ANL');
    expect(projAnalyticsRes.body.data.projects[0].resolvedBugs).toBe(1);
  });

  it('handles empty analytics datasets gracefully for a user with no projects', async () => {
    await User.create({
      name: 'New Tester',
      email: 'newbie@traceloop.dev',
      password: 'Password123!',
      role: 'Tester',
    });
    const newbieAgent = await signInAs('newbie@traceloop.dev');

    const dashRes = await newbieAgent.get('/api/analytics/dashboard');
    expect(dashRes.status).toBe(200);
    expect(dashRes.body.data.summary.totalProjects).toBe(0);
    expect(dashRes.body.data.summary.totalBugs).toBe(0);
    expect(dashRes.body.data.resolutionStats.avgResolutionTimeHours).toBe(0);
  });
});
