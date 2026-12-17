const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const morgan = require('morgan');
const { env } = require('./config/env');
const { getDBState } = require('./config/db');
const { UPLOAD_DIR } = require('./middleware/uploadMiddleware');
const { notFoundHandler, errorHandler } = require('./middleware/errorMiddleware');

const authRoutes = require('./routes/authRoutes');
const userRoutes = require('./routes/userRoutes');
const projectRoutes = require('./routes/projectRoutes');
const bugRoutes = require('./routes/bugRoutes');
const commentRoutes = require('./routes/commentRoutes');
const activityRoutes = require('./routes/activityRoutes');
const analyticsRoutes = require('./routes/analyticsRoutes');

const app = express();

// Trust first proxy when deployed behind Render / Vercel reverse proxies
if (env.isProduction) {
  app.set('trust proxy', 1);
}

// Security headers (allow cross-origin image rendering for uploaded screenshots)
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

app.use(
  cors({
    origin: env.clientUrl,
    credentials: true,
  })
);

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(cookieParser());

if (!env.isTest) {
  app.use(morgan(env.isProduction ? 'combined' : 'dev'));
}

// Serve validated image uploads statically with nosniff header already applied by Helmet
app.use(
  '/uploads',
  express.static(UPLOAD_DIR, {
    fallthrough: false,
    setHeaders: (res) => {
      res.setHeader('Content-Disposition', 'inline');
    },
  })
);

// Health check endpoint
app.get('/api/health', (_req, res) => {
  const dbState = getDBState();
  const isHealthy = dbState === 'connected';

  return res.status(isHealthy ? 200 : 503).json({
    success: isHealthy,
    message: isHealthy
      ? 'TraceLoop API and MongoDB are healthy'
      : 'TraceLoop API is running, but MongoDB is not connected',
    data: {
      status: isHealthy ? 'ok' : 'degraded',
      environment: env.nodeEnv,
      database: dbState,
      timestamp: new Date().toISOString(),
    },
  });
});

// Domain API routes
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/projects', projectRoutes);
app.use('/api/bugs', bugRoutes);
app.use('/api/comments', commentRoutes);
app.use('/api/activities', activityRoutes);
app.use('/api/analytics', analyticsRoutes);

// 404 and centralized error handling
app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
