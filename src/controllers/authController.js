const User = require('../models/User');
const AppError = require('../utils/AppError');
const { signAccessToken } = require('../utils/jwt');
const { validateSignupInput, validateLoginInput } = require('../utils/validators');
const { EVENTS, appEvents } = require('../events/appEvents');

/**
 * POST /api/auth/signup
 * Registers a new user after validating input, checking duplicates, and hashing the password.
 */
async function signup(req, res, next) {
  try {
    const { username, email, password } = validateSignupInput(req.body);

    const existingUser = await User.findOne({
      $or: [{ email }, { username }],
    });

    if (existingUser) {
      const conflictField = existingUser.email === email ? 'email' : 'username';
      throw new AppError(
        `An account with that ${conflictField} already exists`,
        409,
        'DUPLICATE_ACCOUNT'
      );
    }

    const user = await User.create({
      username,
      email,
      password,
    });

    appEvents.publish(EVENTS.USER_REGISTERED, {
      userId: user._id.toString(),
      username: user.username,
    });

    res.status(201).json({
      success: true,
      message: 'User registered successfully',
      data: {
        user: user.toJSON(),
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/auth/login
 * Authenticates credentials and returns a signed JWT along with sanitized user details.
 */
async function login(req, res, next) {
  try {
    const { email, password } = validateLoginInput(req.body);

    const user = await User.findOne({ email }).select('+password');
    if (!user) {
      throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
    }

    const isPasswordValid = await user.comparePassword(password);
    if (!isPasswordValid) {
      throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
    }

    const token = signAccessToken(user);

    appEvents.publish(EVENTS.USER_LOGGED_IN, {
      userId: user._id.toString(),
      username: user.username,
    });

    res.status(200).json({
      success: true,
      message: 'Login successful',
      data: {
        token,
        user: user.toJSON(),
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/auth/me
 * Protected route returning the currently authenticated user's profile.
 */
async function getProfile(req, res, next) {
  try {
    res.status(200).json({
      success: true,
      data: {
        user: req.user,
      },
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  signup,
  login,
  getProfile,
};
