const path = require('path');
const dotenv = require('dotenv');

// Load environment variables from backend/.env if present
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const parsePositiveNumber = (raw, fallback, name) => {
  if (raw === undefined || raw === '') return fallback;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new Error(`Invalid environment variable ${name}: expected a positive number, got "${raw}"`);
  }
  return parsed;
};

const parseThreshold = (raw, fallback) => {
  if (raw === undefined || raw === '') return fallback;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 0.1 || parsed > 0.9) {
    throw new Error(
      `Invalid DUPLICATE_SIMILARITY_THRESHOLD: expected a number between 0.1 and 0.9, got "${raw}"`
    );
  }
  return parsed;
};

const nodeEnv = process.env.NODE_ENV || 'development';
const isTest = nodeEnv === 'test';
const isProduction = nodeEnv === 'production';

const validateEnv = () => {
  const errors = [];

  if (!isTest) {
    if (!process.env.MONGODB_URI) {
      errors.push('MONGODB_URI is required (configure your MongoDB Atlas URI in backend/.env).');
    } else if (
      process.env.MONGODB_URI.includes('<username>') ||
      process.env.MONGODB_URI.includes('<password>')
    ) {
      errors.push('MONGODB_URI still contains placeholder credentials (<username>/<password>).');
    }

    if (!process.env.JWT_SECRET) {
      errors.push('JWT_SECRET is required.');
    } else if (isProduction && process.env.JWT_SECRET.startsWith('replace_with_')) {
      errors.push('JWT_SECRET must be changed from the example placeholder in production.');
    }
  } else if (process.env.MONGODB_TEST_URI) {
    const testUri = process.env.MONGODB_TEST_URI;
    if (testUri === process.env.MONGODB_URI || !testUri.toLowerCase().includes('test')) {
      errors.push(
        'MONGODB_TEST_URI must reference a dedicated test database (name containing "test") and differ from MONGODB_URI.'
      );
    }
  }

  if (errors.length > 0) {
    throw new Error(`Environment validation failed:\n- ${errors.join('\n- ')}`);
  }
};

const env = {
  nodeEnv,
  isTest,
  isProduction,
  port: parsePositiveNumber(process.env.PORT, 5001, 'PORT'),
  mongodbUri: process.env.MONGODB_URI || '',
  mongodbTestUri: process.env.MONGODB_TEST_URI || '',
  jwtSecret: process.env.JWT_SECRET || (isTest ? 'traceloop_isolated_test_secret_key_32chars' : ''),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  cookieName: process.env.COOKIE_NAME || 'traceloop_token',
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  duplicateSimilarityThreshold: parseThreshold(process.env.DUPLICATE_SIMILARITY_THRESHOLD, 0.25),
  maxUploadSizeMb: parsePositiveNumber(process.env.MAX_UPLOAD_SIZE_MB, 5, 'MAX_UPLOAD_SIZE_MB'),
  authRateLimitWindowMs: parsePositiveNumber(
    process.env.AUTH_RATE_LIMIT_WINDOW_MS,
    15 * 60 * 1000,
    'AUTH_RATE_LIMIT_WINDOW_MS'
  ),
  authRateLimitMax: parsePositiveNumber(process.env.AUTH_RATE_LIMIT_MAX, 20, 'AUTH_RATE_LIMIT_MAX'),
};

module.exports = { env, validateEnv };
