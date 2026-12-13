const express = require('express');
const { authenticate, requireRole } = require('../middleware/auth');
const { appEvents } = require('../events/appEvents');

const router = express.Router();

/**
 * GET /api/protected/dashboard
 * Protected route accessible only to authenticated users.
 */
router.get('/dashboard', authenticate, (req, res) => {
  res.status(200).json({
    success: true,
    message: `Welcome to the protected dashboard, ${req.user.username}`,
    data: {
      user: req.user,
    },
  });
});

/**
 * GET /api/protected/admin
 * Role-protected route demonstrating 403 Forbidden for non-admin users.
 */
router.get('/admin', authenticate, requireRole('admin'), (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Admin access granted',
    data: {
      recentEvents: appEvents.getRecentActivity(25),
    },
  });
});

module.exports = router;
