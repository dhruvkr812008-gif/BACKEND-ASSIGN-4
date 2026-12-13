const mongoose = require('mongoose');
const AppError = require('./AppError');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_REGEX = /^[a-zA-Z0-9_]+$/;
const ROOM_REGEX = /^[a-zA-Z0-9_-]{1,50}$/;

function requireNonEmptyString(value, fieldName, errors, { min = 1, max = 1000 } = {}) {
  if (typeof value !== 'string') {
    errors.push(`${fieldName} must be a string`);
    return '';
  }

  const trimmed = value.trim();
  if (trimmed.length < min) {
    errors.push(`${fieldName} must be at least ${min} character(s) long`);
  } else if (trimmed.length > max) {
    errors.push(`${fieldName} must not exceed ${max} characters`);
  }
  return trimmed;
}

function throwIfErrors(errors) {
  if (errors.length > 0) {
    throw new AppError('Validation failed', 400, 'VALIDATION_ERROR', errors);
  }
}

/**
 * Validates user signup payload and returns normalized values.
 */
function validateSignupInput(body = {}) {
  const errors = [];
  const username = requireNonEmptyString(body.username, 'username', errors, { min: 3, max: 30 });
  if (username && !USERNAME_REGEX.test(username)) {
    errors.push('username may only contain letters, numbers, and underscores');
  }

  const email = requireNonEmptyString(body.email, 'email', errors, { min: 5, max: 254 }).toLowerCase();
  if (email && !EMAIL_REGEX.test(email)) {
    errors.push('email must be a valid email address');
  }

  if (typeof body.password !== 'string') {
    errors.push('password must be a string');
  } else if (body.password.length < 6) {
    errors.push('password must be at least 6 characters long');
  } else if (body.password.length > 128) {
    errors.push('password must not exceed 128 characters');
  }

  throwIfErrors(errors);
  return { username, email, password: body.password };
}

/**
 * Validates user login payload and returns normalized credentials.
 */
function validateLoginInput(body = {}) {
  const errors = [];
  const email = requireNonEmptyString(body.email, 'email', errors, { min: 5, max: 254 }).toLowerCase();
  if (email && !EMAIL_REGEX.test(email)) {
    errors.push('email must be a valid email address');
  }

  if (typeof body.password !== 'string' || body.password.length === 0) {
    errors.push('password is required');
  }

  throwIfErrors(errors);
  return { email, password: body.password };
}

/**
 * Validates note creation or update payload.
 * @param {object} body
 * @param {{ partial?: boolean }} [options]
 */
function validateNoteInput(body = {}, { partial = false } = {}) {
  const errors = [];
  const result = {};

  const hasTitle = Object.prototype.hasOwnProperty.call(body, 'title');
  const hasContent = Object.prototype.hasOwnProperty.call(body, 'content');
  const hasTags = Object.prototype.hasOwnProperty.call(body, 'tags');

  if (!partial || hasTitle) {
    result.title = requireNonEmptyString(body.title, 'title', errors, { min: 1, max: 150 });
  }

  if (!partial || hasContent) {
    result.content = requireNonEmptyString(body.content, 'content', errors, { min: 1, max: 10000 });
  }

  if (hasTags) {
    if (!Array.isArray(body.tags) || body.tags.some((t) => typeof t !== 'string')) {
      errors.push('tags must be an array of strings');
    } else {
      result.tags = body.tags.map((t) => t.trim()).filter(Boolean).slice(0, 20);
    }
  }

  if (partial && !hasTitle && !hasContent && !hasTags) {
    errors.push('At least one field (title, content, or tags) must be provided');
  }

  throwIfErrors(errors);
  return result;
}

/**
 * Validates a MongoDB ObjectId parameter.
 */
function validateObjectId(id, label = 'Resource ID') {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(`Invalid ${label}`, 400, 'INVALID_ID');
  }
}

/**
 * Validates chat message input for Socket.IO and REST chat endpoints.
 */
function validateChatMessageInput(payload = {}) {
  const errors = [];
  const content = requireNonEmptyString(payload.content, 'content', errors, { min: 1, max: 2000 });

  let room = 'general';
  if (payload.room !== undefined) {
    room = requireNonEmptyString(payload.room, 'room', errors, { min: 1, max: 50 });
    if (room && !ROOM_REGEX.test(room)) {
      errors.push('room may only contain letters, numbers, underscores, and hyphens');
    }
  }

  throwIfErrors(errors);
  return { content, room };
}

/**
 * Validates room name for joining/leaving Socket.IO rooms.
 */
function validateRoomName(room) {
  if (typeof room !== 'string' || !ROOM_REGEX.test(room.trim())) {
    throw new AppError('Invalid room name', 400, 'VALIDATION_ERROR');
  }
  return room.trim();
}

module.exports = {
  validateSignupInput,
  validateLoginInput,
  validateNoteInput,
  validateObjectId,
  validateChatMessageInput,
  validateRoomName,
};
