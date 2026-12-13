const Message = require('../models/Message');
const { validateRoomName } = require('../utils/validators');

/**
 * GET /api/chat/messages
 * Returns recent chat messages for a room (defaults to 'general').
 */
async function getMessages(req, res, next) {
  try {
    const room = req.query.room ? validateRoomName(req.query.room) : 'general';
    const rawLimit = Number.parseInt(req.query.limit, 10);
    const limit = Number.isInteger(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 100) : 50;

    const messages = await Message.find({ room })
      .sort({ createdAt: -1 })
      .limit(limit);

    res.status(200).json({
      success: true,
      room,
      count: messages.length,
      data: {
        messages: messages.reverse().map((msg) => msg.toJSON()),
      },
    });
  } catch (err) {
    next(err);
  }
}

module.exports = { getMessages };
