const AppError = require('../utils/AppError');

/**
 * Handles unmatched routes with a consistent 404 JSON response.
 */
function notFoundHandler(req, _res, next) {
  next(new AppError(`Route ${req.method} ${req.originalUrl} not found`, 404, 'ROUTE_NOT_FOUND'));
}

/**
 * Global Express error-handling middleware.
 * Normalizes validation, JWT, Mongoose, and unexpected errors without leaking sensitive internals.
 */
function errorHandler(err, _req, res, _next) {
  let statusCode = err.statusCode || 500;
  let code = err.code || 'INTERNAL_ERROR';
  let message = err.isOperational ? err.message : 'An unexpected internal error occurred';
  let details = err.details;

  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    statusCode = 400;
    code = 'INVALID_JSON';
    message = 'Malformed JSON request body';
  } else if (err.name === 'ValidationError') {
    statusCode = 400;
    code = 'VALIDATION_ERROR';
    message = 'Validation failed';
    details = Object.values(err.errors).map((e) => e.message);
  } else if (err.name === 'CastError') {
    statusCode = 400;
    code = 'INVALID_ID';
    message = `Invalid ${err.path || 'identifier'} format`;
  } else if (err.code === 11000) {
    statusCode = 409;
    code = 'DUPLICATE_RESOURCE';
    const fields = err.keyPattern ? Object.keys(err.keyPattern) : ['field'];
    message = `An account with that ${fields.join(', ')} already exists`;
  } else if (err.name === 'TokenExpiredError') {
    statusCode = 401;
    code = 'TOKEN_EXPIRED';
    message = 'Authentication token has expired';
  } else if (err.name === 'JsonWebTokenError' || err.name === 'NotBeforeError') {
    statusCode = 401;
    code = 'TOKEN_INVALID';
    message = 'Invalid authentication token';
  }

  if (statusCode >= 500 && process.env.NODE_ENV !== 'test') {
    console.error('[ServerError]', err);
  }

  const responseBody = {
    success: false,
    error: {
      code,
      message,
    },
  };

  if (details && details.length > 0) {
    responseBody.error.details = details;
  }

  res.status(statusCode).json(responseBody);
}

module.exports = {
  notFoundHandler,
  errorHandler,
};
