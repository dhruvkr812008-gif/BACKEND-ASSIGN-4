const express = require('express');
const { signup, login, getProfile } = require('../controllers/authController');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

router.post('/signup', signup);
router.post('/register', signup);
router.post('/login', login);
router.get('/me', authenticate, getProfile);

module.exports = router;
