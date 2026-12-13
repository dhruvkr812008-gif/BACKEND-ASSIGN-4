const express = require('express');
const { getMessages } = require('../controllers/chatController');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate);
router.get('/messages', getMessages);

module.exports = router;
