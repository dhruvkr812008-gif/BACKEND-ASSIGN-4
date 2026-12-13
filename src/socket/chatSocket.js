const { Server } = require('socket.io');
const Message = require('../models/Message');
const { authenticateToken } = require('../middleware/auth');
const { validateChatMessageInput, validateRoomName } = require('../utils/validators');
const { EVENTS, appEvents } = require('../events/appEvents');

function extractSocketToken(socket) {
  const authToken = socket.handshake.auth && socket.handshake.auth.token;
  if (typeof authToken === 'string' && authToken.trim()) {
    return authToken.startsWith('Bearer ') ? authToken.slice(7).trim() : authToken.trim();
  }

  const headerAuth = socket.handshake.headers && socket.handshake.headers.authorization;
  if (typeof headerAuth === 'string' && headerAuth.startsWith('Bearer ')) {
    return headerAuth.slice(7).trim();
  }

  return '';
}

function sendAck(ack, payload) {
  if (typeof ack === 'function') {
    ack(payload);
  }
}

/**
 * Initializes Socket.IO real-time communication with JWT handshake authentication,
 * room support, persisted user-attributed chat messages, and event-driven hooks.
 * @param {import('http').Server} httpServer
 * @param {{ corsOrigin?: string }} [options]
 */
function initializeSocketServer(httpServer, { corsOrigin = '*' } = {}) {
  const io = new Server(httpServer, {
    cors: {
      origin: corsOrigin,
      methods: ['GET', 'POST'],
    },
  });

  // Tracks active sockets by socket.id -> authenticated user
  const activeUsers = new Map();

  function getOnlineUsersList() {
    const uniqueUsers = new Map();
    for (const user of activeUsers.values()) {
      uniqueUsers.set(user.id, { id: user.id, username: user.username });
    }
    return Array.from(uniqueUsers.values());
  }

  // Authenticate every Socket.IO connection using JWT before allowing chat events.
  io.use(async (socket, next) => {
    try {
      const token = extractSocketToken(socket);
      const user = await authenticateToken(token);
      socket.user = user;
      next();
    } catch (err) {
      next(new Error(err.message || 'Authentication failed'));
    }
  });

  io.on('connection', (socket) => {
    const { user } = socket;
    activeUsers.set(socket.id, user);

    // Join default public room and private user channel.
    socket.join('general');
    socket.join(`user:${user.id}`);

    appEvents.publish(EVENTS.USER_CONNECTED, {
      userId: user.id,
      username: user.username,
      socketId: socket.id,
    });

    socket.emit('connected', {
      user,
      onlineUsers: getOnlineUsersList(),
    });

    io.emit('users_online', {
      onlineUsers: getOnlineUsersList(),
    });

    socket.to('general').emit('user_joined', {
      user: { id: user.id, username: user.username },
      room: 'general',
    });

    socket.on('join_room', (roomName, ack) => {
      try {
        const room = validateRoomName(roomName);
        socket.join(room);
        sendAck(ack, { success: true, room });
        socket.to(room).emit('user_joined', {
          user: { id: user.id, username: user.username },
          room,
        });
      } catch (err) {
        const error = { code: err.code || 'VALIDATION_ERROR', message: err.message };
        socket.emit('chat_error', error);
        sendAck(ack, { success: false, error });
      }
    });

    socket.on('send_message', async (payload, ack) => {
      try {
        const { content, room } = validateChatMessageInput(payload);

        if (!socket.rooms.has(room)) {
          socket.join(room);
        }

        const savedMessage = await Message.create({
          sender: user.id,
          senderUsername: user.username,
          room,
          content,
        });

        const messagePayload = savedMessage.toJSON();

        appEvents.publish(EVENTS.MESSAGE_SENT, {
          messageId: messagePayload.id,
          userId: user.id,
          username: user.username,
          room,
        });

        io.to(room).emit('receive_message', messagePayload);
        sendAck(ack, { success: true, data: messagePayload });
      } catch (err) {
        const error = {
          code: err.code || 'MESSAGE_ERROR',
          message: err.isOperational ? err.message : 'Failed to send message',
          details: err.details,
        };
        socket.emit('chat_error', error);
        sendAck(ack, { success: false, error });
      }
    });

    socket.on('typing', (payload = {}) => {
      try {
        const room = payload.room ? validateRoomName(payload.room) : 'general';
        socket.to(room).emit('user_typing', {
          userId: user.id,
          username: user.username,
          room,
        });
      } catch {
        // Ignore malformed typing indicators without disrupting socket session.
      }
    });

    socket.on('disconnect', (reason) => {
      activeUsers.delete(socket.id);

      appEvents.publish(EVENTS.USER_DISCONNECTED, {
        userId: user.id,
        username: user.username,
        socketId: socket.id,
        reason,
      });

      io.emit('users_online', {
        onlineUsers: getOnlineUsersList(),
      });

      socket.broadcast.emit('user_left', {
        user: { id: user.id, username: user.username },
      });
    });
  });

  return io;
}

module.exports = { initializeSocketServer };
