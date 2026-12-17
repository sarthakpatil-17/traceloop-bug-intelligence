const request = require('supertest');
const { MongoMemoryReplSet } = require('mongodb-memory-server');
const app = require('../src/app');
const { connectDB, disconnectDB } = require('../src/config/db');
const { validateEnv } = require('../src/config/env');

describe('Phase 2 Setup: Health & Environment Verification', () => {
  let replSet;

  afterAll(async () => {
    await disconnectDB();
    if (replSet) {
      await replSet.stop();
    }
  });

  it('returns 503 degraded status on GET /api/health before DB connection', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(503);
    expect(res.body.success).toBe(false);
    expect(res.body.data.database).toBe('disconnected');
  });

  it('connects to isolated MongoMemoryReplSet and returns 200 on GET /api/health', async () => {
    replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    const uri = replSet.getUri('traceloop_test');

    await connectDB(uri);
    const res = await request(app).get('/api/health');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('ok');
    expect(res.body.data.database).toBe('connected');
    expect(res.body.data.environment).toBe('test');
  }, 60000);

  it('validates test environment isolation rules', () => {
    expect(() => validateEnv()).not.toThrow();
  });
});
