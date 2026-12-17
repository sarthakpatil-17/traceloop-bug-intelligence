const fs = require('fs');
const path = require('path');
const request = require('supertest');
const app = require('../src/app');
const { User } = require('../src/models/User');
const { UPLOAD_DIR } = require('../src/middleware/uploadMiddleware');
const { startTestDB, clearTestDB, stopTestDB } = require('./setup/testDb');

const signInAs = async (email, password = 'Password123!') => {
  const agent = request.agent(app);
  await agent.post('/api/auth/login').send({ email, password });
  return agent;
};

const VALID_PNG_BUFFER = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
  0x89, 0x00, 0x00, 0x00, 0x0a, 0x49, 0x44, 0x41,
  0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00,
  0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00,
  0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae,
  0x42, 0x60, 0x82,
]);

// Minimal valid JPEG header bytes (FF D8 FF E0 + 16 bytes)
const VALID_JPEG_BUFFER = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46,
  0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01,
  0x00, 0x01, 0x00, 0x00, 0xff, 0xd9,
]);

// Minimal valid RIFF....WEBP header bytes (16 bytes)
const VALID_WEBP_BUFFER = Buffer.from([
  0x52, 0x49, 0x46, 0x46, 0x08, 0x00, 0x00, 0x00,
  0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20,
]);

describe('Duplicate Detection & Hardened File Uploads', () => {
  let adminAgent;
  let projectId;
  let secondProjectId;
  const createdUploadFiles = [];

  beforeAll(async () => {
    await startTestDB();
  }, 60000);

  beforeEach(async () => {
    await User.create({
      name: 'Admin User',
      email: 'admin@traceloop.dev',
      password: 'Password123!',
      role: 'Admin',
    });
    adminAgent = await signInAs('admin@traceloop.dev');
    const projRes = await adminAgent.post('/api/projects').send({
      name: 'Checkout Portal',
      description: 'Frontend checkout and payment UI',
      key: 'CHK',
    });
    projectId = projRes.body.data.project._id;

    const proj2Res = await adminAgent.post('/api/projects').send({
      name: 'Notification Service',
      description: 'Email and SMS notifications',
      key: 'NOTIF',
    });
    secondProjectId = proj2Res.body.data.project._id;
  });

  afterEach(async () => {
    await clearTestDB();
  });

  afterAll(async () => {
    for (const filename of createdUploadFiles) {
      const target = path.join(UPLOAD_DIR, filename);
      if (fs.existsSync(target)) {
        fs.unlinkSync(target);
      }
    }
    await stopTestDB();
  });

  it('detects similar open bugs, scopes per project, ignores unrelated/resolved bugs, and respects threshold', async () => {
    const openBug = await adminAgent.post('/api/bugs').send({
      projectId,
      title: 'Stripe webhook timeout on checkout confirmation page',
      description: 'Checkout confirmation spins indefinitely when Stripe webhook times out',
      stepsToReproduce: 'Complete card payment on slow network',
      expectedResult: 'Shows confirmation page',
      actualResult: 'Spinner hangs forever',
    });
    expect(openBug.status).toBe(201);

    const resolvedBug = await adminAgent.post('/api/bugs').send({
      projectId,
      title: 'Footer alignment broken on mobile Safari',
      description: 'Footer links wrap unevenly on iPhone viewport',
      stepsToReproduce: 'Open mobile Safari',
      expectedResult: 'Clean two-column footer',
      actualResult: 'Overlapping links',
    });
    await adminAgent.patch(`/api/bugs/${resolvedBug.body.data.bug._id}/status`).send({
      status: 'Resolved',
      resolutionSummary: 'Added flex-wrap and responsive gap.',
    });

    // Similar bug in same project matches
    const dupCheck = await adminAgent.post('/api/bugs/check-duplicates').send({
      projectId,
      title: 'Checkout confirmation hangs on Stripe webhook timeout',
      description: 'Spinning loader never stops after Stripe webhook times out on checkout',
      threshold: 0.25,
    });
    expect(dupCheck.status).toBe(200);
    expect(dupCheck.body.data.advisoryOnly).toBe(true);
    expect(dupCheck.body.data.matches.length).toBeGreaterThanOrEqual(1);
    expect(dupCheck.body.data.matches[0].bugKey).toBe('CHK-001');
    expect(dupCheck.body.data.matches[0].similarityPercent).toBeGreaterThanOrEqual(25);

    // Higher threshold (0.90) filters out partial match
    const strictCheck = await adminAgent.post('/api/bugs/check-duplicates').send({
      projectId,
      title: 'Checkout confirmation hangs on Stripe webhook timeout',
      description: 'Spinning loader never stops after Stripe webhook times out on checkout',
      threshold: 0.9,
    });
    expect(strictCheck.body.data.matches).toHaveLength(0);

    // Unrelated report in same project does not match
    const unrelatedCheck = await adminAgent.post('/api/bugs/check-duplicates').send({
      projectId,
      title: 'Dark mode contrast issue on settings modal',
      description: 'Dropdown border barely visible in dark theme settings panel',
    });
    expect(unrelatedCheck.body.data.matches).toHaveLength(0);

    // Similar report in a DIFFERENT project is isolated and does not cross-match
    const crossProjectCheck = await adminAgent.post('/api/bugs/check-duplicates').send({
      projectId: secondProjectId,
      title: 'Stripe webhook timeout on checkout confirmation page',
      description: 'Checkout confirmation spins indefinitely when Stripe webhook times out',
    });
    expect(crossProjectCheck.body.data.matches).toHaveLength(0);

    // Resolved bugs are ignored
    const resolvedCheck = await adminAgent.post('/api/bugs/check-duplicates').send({
      projectId,
      title: 'Footer alignment broken on mobile Safari',
      description: 'Footer links wrap unevenly on iPhone viewport',
    });
    expect(resolvedCheck.body.data.matches).toHaveLength(0);
  });

  it('accepts valid PNG, JPEG, and WEBP uploads with randomized filenames', async () => {
    const cases = [
      { buf: VALID_PNG_BUFFER, name: 'shot.png', mime: 'image/png', ext: '.png' },
      { buf: VALID_JPEG_BUFFER, name: 'shot.jpeg', mime: 'image/jpeg', ext: '.jpg' },
      { buf: VALID_WEBP_BUFFER, name: 'shot.webp', mime: 'image/webp', ext: '.webp' },
    ];

    for (const item of cases) {
      const res = await adminAgent
        .post('/api/bugs')
        .field('projectId', projectId)
        .field('title', `Valid upload test ${item.ext}`)
        .field('description', 'Testing valid magic-byte image upload handling')
        .field('stepsToReproduce', 'Attach image and submit')
        .field('expectedResult', 'Uploaded cleanly')
        .field('actualResult', 'Verifying storage')
        .attach('screenshot', item.buf, {
          filename: item.name,
          contentType: item.mime,
        });

      expect(res.status).toBe(201);
      const att = res.body.data.bug.attachment;
      expect(att).toBeTruthy();
      expect(att.filename).not.toBe(item.name);
      expect(att.filename.endsWith(item.ext)).toBe(true);
      createdUploadFiles.push(att.filename);
    }
  });

  it('rejects oversized files (>5MB), MIME mismatches, disguised HTML/EXE, and invalid extensions', async () => {
    // 1. Oversized file (5.1 MB)
    const oversized = Buffer.concat([VALID_PNG_BUFFER, Buffer.alloc(5.1 * 1024 * 1024)]);
    const overRes = await adminAgent
      .post('/api/bugs')
      .field('projectId', projectId)
      .field('title', 'Oversized upload attempt')
      .field('description', 'Attempting to upload an oversized 5.1MB file')
      .field('stepsToReproduce', 'Attach >5MB image')
      .field('expectedResult', 'Rejected with 400')
      .field('actualResult', 'Testing Multer size limit')
      .attach('screenshot', oversized, {
        filename: 'huge.png',
        contentType: 'image/png',
      });
    expect(overRes.status).toBe(400);
    expect(overRes.body.message).toMatch(/5 MB/i);

    // 2. MIME mismatch (.png filename with image/jpeg Content-Type)
    const mimeMismatch = await adminAgent
      .post('/api/bugs')
      .field('projectId', projectId)
      .field('title', 'MIME mismatch attempt')
      .field('description', 'Uploading JPEG mime with PNG extension')
      .field('stepsToReproduce', 'Send mismatched extension and MIME')
      .field('expectedResult', 'Rejected with 400')
      .field('actualResult', 'Testing MIME validation')
      .attach('screenshot', VALID_JPEG_BUFFER, {
        filename: 'fake.png',
        contentType: 'image/jpeg',
      });
    expect(mimeMismatch.status).toBe(400);

    // 3. Disguised HTML inside .png
    const spoofedUpload = await adminAgent
      .post('/api/bugs')
      .field('projectId', projectId)
      .field('title', 'Spoofed upload attempt')
      .field('description', 'Attempting to upload HTML script renamed to .png')
      .field('stepsToReproduce', 'Attach HTML file as PNG')
      .field('expectedResult', 'Rejected')
      .field('actualResult', 'Testing magic byte check')
      .attach('screenshot', Buffer.from('<html><script>alert(1)</script></html>'), {
        filename: 'evil.png',
        contentType: 'image/png',
      });
    expect(spoofedUpload.status).toBe(400);
    expect(spoofedUpload.body.message).toMatch(/signature/i);

    // 4. Disallowed extension (.exe)
    const exeUpload = await adminAgent
      .post('/api/bugs')
      .field('projectId', projectId)
      .field('title', 'Executable upload attempt')
      .field('description', 'Attempting to upload an executable binary')
      .field('stepsToReproduce', 'Attach .exe file')
      .field('expectedResult', 'Rejected')
      .field('actualResult', 'Testing extension filter')
      .attach('screenshot', Buffer.from('MZ executable bytes here'), {
        filename: 'payload.exe',
        contentType: 'application/x-msdownload',
      });
    expect(exeUpload.status).toBe(400);

    // 5. Missing uploaded file returns 404 (not 500)
    const missingUpload = await adminAgent.get('/uploads/does-not-exist.png');
    expect(missingUpload.status).toBe(404);
  });
});
