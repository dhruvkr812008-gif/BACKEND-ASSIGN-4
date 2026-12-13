const User = require('../models/User');
const AppError = require('../utils/AppError');
const { verifyAccessToken } = require('../utils/jwt');

/**
 * Resolves and verifies a JWT, returning the active user summary.
 * Shared by both Express HTTP authentication and Socket.IO handshake authentication.
 * @param {string} rawToken
 */
async function authenticateToken(rawToken) {
  if (!rawToken || typeof rawToken !== 'string' || !rawToken.trim()) {
    throw new AppError('Authentication token is missing', 401, 'TOKEN_MISSING');
  }

  let decoded;
  try {
    decoded = verifyAccessToken(rawToken.trim());
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      throw new AppError('Authentication token has expired', 401, 'TOKEN_EXPIRED');
    }
    throw new AppError('Invalid authentication token', 401, 'TOKEN_INVALID');
  }

  if (!decoded || !decoded.sub) {
    throw new AppError('Invalid authentication token payload', 401, 'TOKEN_INVALID');
  }

  const user = await User.findById(decoded.sub);
  if (!user) {
    throw new AppError('User associated with token no longer exists', 401, 'USER_NOT_FOUND');
  }

  return {
    id: user._id.toString(),
    username: user.username,
    email: user.email,
    role: user.role,
  };
}

/**
 * Express middleware that requires a valid Bearer JWT in the Authorization header.
 */
async function authenticate(req, _res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AppError('Authorization header missing or malformed', 401, 'TOKEN_MISSING');
    }

    const token = authHeader.slice(7).trim();
    req.user = await authenticateToken(token);
    next();
  } catch (err) {
    next(err);
  }
}

/**
 * Express middleware factory for role-based access control on protected routes.
 * @param {...string} allowedRoles
 */
function requireRole(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(new AppError('Forbidden: insufficient permissions', 403, 'FORBIDDEN'));
    }
    return next();
  };
}

/**
 * Verifies that the authenticated user owns the target resource.
 * Throws 403 Forbidden if ownership does not match.
 * @param {string|object} resourceOwnerId
 * @param {string} currentUserId
 */
function assertResourceOwnership(resourceOwnerId, currentUserId) {
  const ownerStr = resourceOwnerId ? resourceOwnerId.toString() : '';
  if (ownerStr !== currentUserId) {
    throw new AppError(
      'Forbidden: you do not have permission to access or modify this resource',
      403,
      'FORBIDDEN'
    );
  }
}

module.exports = {
  authenticateToken,
  authenticate,
  requireRole,
  assertResourceOwnership,
};
