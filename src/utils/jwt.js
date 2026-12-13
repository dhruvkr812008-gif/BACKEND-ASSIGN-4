const jwt = require('jsonwebtoken');
const { getEnvConfig } = require('../config/env');

/**
 * Signs a JWT containing the authenticated user's essential identity claims.
 * @param {{ id?: string, _id?: object, username: string, email: string, role?: string }} user
 * @param {object} [options]
 * @returns {string}
 */
function signAccessToken(user, options = {}) {
  const { jwtSecret, jwtExpiresIn } = getEnvConfig();
  const userId = user.id || (user._id ? user._id.toString() : undefined);

  if (!userId) {
    throw new Error('Cannot sign JWT without a user ID');
  }

  const payload = {
    sub: userId,
    username: user.username,
    email: user.email,
    role: user.role || 'user',
  };

  return jwt.sign(payload, jwtSecret, {
    expiresIn: options.expiresIn || jwtExpiresIn,
  });
}

/**
 * Verifies a JWT string using the configured secret and returns its decoded payload.
 * @param {string} token
 * @returns {object}
 */
function verifyAccessToken(token) {
  const { jwtSecret } = getEnvConfig();
  return jwt.verify(token, jwtSecret);
}

module.exports = {
  signAccessToken,
  verifyAccessToken,
};
