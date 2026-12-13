const dotenv = require('dotenv');

dotenv.config({ quiet: true });

function parsePositiveInt(value, fallback) {
  const parsed = Number.parseInt(value, 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

/**
 * Reads and validates required runtime configuration from environment variables.
 * Never provides hardcoded fallback secrets for sensitive values.
 */
function getEnvConfig() {
  const jwtSecret = process.env.JWT_SECRET;
  const mongodbUri = process.env.MONGODB_URI;

  if (!jwtSecret || !jwtSecret.trim()) {
    throw new Error('Missing required environment variable: JWT_SECRET');
  }

  if (!mongodbUri || !mongodbUri.trim()) {
    throw new Error('Missing required environment variable: MONGODB_URI');
  }

  return {
    nodeEnv: process.env.NODE_ENV || 'development',
    port: parsePositiveInt(process.env.PORT, 5000),
    mongodbUri: mongodbUri.trim(),
    jwtSecret: jwtSecret.trim(),
    jwtExpiresIn: (process.env.JWT_EXPIRES_IN || '1h').trim(),
    bcryptSaltRounds: parsePositiveInt(process.env.BCRYPT_SALT_ROUNDS, 10),
    corsOrigin: (process.env.CORS_ORIGIN || '*').trim(),
  };
}

module.exports = { getEnvConfig };
