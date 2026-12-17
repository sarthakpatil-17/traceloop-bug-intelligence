const { validateEnv } = require('../config/env');
const { connectDB, disconnectDB } = require('../config/db');
const { User } = require('../models/User');
const { Project } = require('../models/Project');
const { Bug } = require('../models/Bug');
const Comment = require('../models/Comment');
const { generateNextBugKey } = require('../services/bugIdService');
const { logActivity } = require('../services/activityService');

const seed = async () => {
  if (process.env.NODE_ENV === 'production' && process.env.ALLOW_PRODUCTION_SEED !== 'true') {
    throw new Error(
      'Refusing to run demo seed script in production without ALLOW_PRODUCTION_SEED=true.'
    );
  }

  validateEnv();
  await connectDB();

  const adminEmail = process.env.SEED_ADMIN_EMAIL || 'admin@traceloop.dev';
  const adminPassword = process.env.SEED_ADMIN_PASSWORD;
  const demoPassword = process.env.SEED_DEMO_PASSWORD || adminPassword;

  if (!adminPassword || adminPassword.startsWith('<')) {
    throw new Error('Set SEED_ADMIN_PASSWORD in backend/.env before running npm run seed.');
  }

  let admin = await User.findOne({ email: adminEmail });
  if (!admin) {
    admin = await User.create({
      name: 'Aarav Mehta',
      email: adminEmail,
      password: adminPassword,
      role: 'Admin',
      jobTitle: 'Engineering Lead',
    });
    console.log(`[Seed] Created Admin account: ${adminEmail}`);
  } else {
    console.log(`[Seed] Admin account already exists: ${adminEmail}`);
  }

  let developer = await User.findOne({ email: 'dev@traceloop.dev' });
  if (!developer) {
    developer = await User.create({
      name: 'Priya Nair',
      email: 'dev@traceloop.dev',
      password: demoPassword,
      role: 'Developer',
      jobTitle: 'Senior Backend Engineer',
    });
    console.log('[Seed] Created Developer account: dev@traceloop.dev');
  }

  let tester = await User.findOne({ email: 'qa@traceloop.dev' });
  if (!tester) {
    tester = await User.create({
      name: 'Rohan Kulkarni',
      email: 'qa@traceloop.dev',
      password: demoPassword,
      role: 'Tester',
      jobTitle: 'QA Engineer',
    });
    console.log('[Seed] Created Tester account: qa@traceloop.dev');
  }

  const existingProjects = await Project.countDocuments();
  if (existingProjects === 0) {
    const payProject = await Project.create({
      name: 'Payment Gateway',
      description: 'Core checkout, Stripe/UPI webhook settlement, and invoice reconciliation service.',
      key: 'PAY',
      status: 'Active',
      owner: admin._id,
      members: [{ user: admin._id }, { user: developer._id }, { user: tester._id }],
    });

    const authProject = await Project.create({
      name: 'Identity & SSO',
      description: 'OAuth2 token exchange, session rotation, and role-based permission gateway.',
      key: 'AUTH',
      status: 'Active',
      owner: admin._id,
      members: [{ user: admin._id }, { user: developer._id }, { user: tester._id }],
    });

    await logActivity({
      project: payProject._id,
      actor: admin._id,
      actionType: 'PROJECT_CREATED',
      description: 'Created project Payment Gateway (PAY)',
    });

    await logActivity({
      project: authProject._id,
      actor: admin._id,
      actionType: 'PROJECT_CREATED',
      description: 'Created project Identity & SSO (AUTH)',
    });

    const sampleBugs = [
      {
        project: payProject,
        title: 'Checkout webhook retries fail with 500 on duplicate idempotency key',
        description:
          'When Stripe delivers a retry webhook with the same idempotency key during high concurrency, the settlement handler throws an unhandled duplicate key exception.',
        severity: 'Critical',
        priority: 'Urgent',
        status: 'In Progress',
        reporter: tester._id,
        assignee: developer._id,
        environment: 'Staging',
        stepsToReproduce: '1. Trigger checkout payment\n2. Replay webhook payload twice within 200ms',
        expectedResult: 'Second delivery returns 200 OK idempotently',
        actualResult: 'Server responds with HTTP 500 Internal Server Error',
        browserOs: 'Node 22 / macOS',
      },
      {
        project: payProject,
        title: 'PDF invoice download truncates multi-line billing address',
        description:
          'Invoices with more than 3 address lines clip the postal code at the right margin in the generated PDF layout.',
        severity: 'Medium',
        priority: 'Normal',
        status: 'Open',
        reporter: tester._id,
        assignee: null,
        environment: 'Production',
        stepsToReproduce: '1. Add 4-line billing address\n2. Click Download Invoice PDF',
        expectedResult: 'Full billing address wraps cleanly',
        actualResult: 'Fourth line overflows and clips postal code',
        browserOs: 'Chrome 130 / Windows 11',
      },
      {
        project: payProject,
        title: 'Currency rounding mismatch on JPY refunds',
        description:
          'Zero-decimal currencies such as JPY were multiplied by 100 during refund calculation, causing gateway rejection.',
        severity: 'High',
        priority: 'High',
        status: 'Resolved',
        reporter: tester._id,
        assignee: developer._id,
        environment: 'Production',
        stepsToReproduce: '1. Create JPY order for 2500\n2. Issue full refund from admin panel',
        expectedResult: 'Refund amount sent as 2500',
        actualResult: 'Gateway received 250000 and rejected request',
        browserOs: 'Safari 18 / macOS',
        resolutionSummary: 'Added zero-decimal currency lookup table before minor-unit conversion.',
        resolvedAt: new Date(Date.now() - 2 * 60 * 60 * 1000),
      },
      {
        project: authProject,
        title: 'Session cookie not cleared on logout when tab is idle',
        description:
          'Clicking logout after 30 minutes of idle time keeps the HttpOnly cookie active until hard refresh.',
        severity: 'High',
        priority: 'High',
        status: 'In Review',
        reporter: tester._id,
        assignee: developer._id,
        environment: 'Staging',
        stepsToReproduce: '1. Sign in\n2. Wait 30m\n3. Click Logout',
        expectedResult: 'Cookie cleared immediately and redirected to /login',
        actualResult: 'User stays on dashboard until manual reload',
        browserOs: 'Firefox 132 / Ubuntu',
      },
    ];

    for (const item of sampleBugs) {
      const bugKey = await generateNextBugKey(item.project);
      const createdAt = new Date(Date.now() - 12 * 60 * 60 * 1000);
      const bug = await Bug.create({
        bugKey,
        title: item.title,
        description: item.description,
        project: item.project._id,
        severity: item.severity,
        priority: item.priority,
        status: item.status,
        reporter: item.reporter,
        assignee: item.assignee,
        environment: item.environment,
        stepsToReproduce: item.stepsToReproduce,
        expectedResult: item.expectedResult,
        actualResult: item.actualResult,
        browserOs: item.browserOs,
        resolutionSummary: item.resolutionSummary || '',
        resolvedAt: item.resolvedAt || null,
        createdAt,
      });

      await logActivity({
        project: item.project._id,
        bug: bug._id,
        actor: item.reporter,
        actionType: 'BUG_CREATED',
        description: `Reported ${bug.bugKey}: ${bug.title}`,
      });

      if (item.status === 'Resolved') {
        await logActivity({
          project: item.project._id,
          bug: bug._id,
          actor: developer._id,
          actionType: 'BUG_RESOLVED',
          description: `Changed status of ${bug.bugKey} from In Review to Resolved`,
        });
      }

      if (bug.bugKey === 'PAY-001') {
        await Comment.create({
          bug: bug._id,
          author: developer._id,
          content: 'Reproduced locally — adding an upsert guard on the idempotency index.',
        });
      }
    }
    console.log('[Seed] Created sample projects, bugs, comments, and activities.');
  } else {
    console.log('[Seed] Projects already exist; skipping sample project/bug creation.');
  }

  await disconnectDB();
};

seed().catch((err) => {
  console.error('[Seed] Failed:', err.message);
  process.exit(1);
});
