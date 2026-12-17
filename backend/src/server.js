const { env, validateEnv } = require('./config/env');
const { connectDB } = require('./config/db');
const app = require('./app');

const startServer = async () => {
  try {
    validateEnv();
  } catch (err) {
    console.error(`[TraceLoop] ${err.message}`);
    process.exit(1);
  }

  try {
    await connectDB();
    console.log('[TraceLoop] Connected to MongoDB Atlas successfully.');
  } catch (err) {
    console.error(`[TraceLoop] MongoDB connection failed: ${err.message}`);
    if (env.isProduction) {
      process.exit(1);
    }
    console.warn(
      '[TraceLoop] Continuing in degraded mode so /api/health reports database state. Check MONGODB_URI in backend/.env.'
    );
  }

  const server = app.listen(env.port, () => {
    console.log(`[TraceLoop] Backend server listening on http://localhost:${env.port} (${env.nodeEnv})`);
  });

  const shutdown = () => {
    server.close(() => process.exit(0));
  };

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
};

startServer();
