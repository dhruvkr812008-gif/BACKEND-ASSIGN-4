const { EVENTS, appEvents } = require('./appEvents');

let listenersRegistered = false;

/**
 * Registers event listeners and handlers for all application events.
 * Idempotent so repeated app initializations in tests do not duplicate handlers.
 * @param {{ logger?: (line: string) => void }} [options]
 */
function registerEventListeners({ logger } = {}) {
  if (listenersRegistered) {
    return;
  }

  const log = typeof logger === 'function' ? logger : (msg) => {
    if (process.env.NODE_ENV !== 'test') {
      console.log(msg);
    }
  };

  appEvents.on(EVENTS.USER_REGISTERED, (data) => {
    appEvents.recordActivity(data);
    log(`[EVENT:${EVENTS.USER_REGISTERED}] User "${data.username}" (${data.userId}) registered at ${data.timestamp}`);
  });

  appEvents.on(EVENTS.USER_LOGGED_IN, (data) => {
    appEvents.recordActivity(data);
    log(`[EVENT:${EVENTS.USER_LOGGED_IN}] User "${data.username}" (${data.userId}) logged in at ${data.timestamp}`);
  });

  appEvents.on(EVENTS.USER_CONNECTED, (data) => {
    appEvents.recordActivity(data);
    log(`[EVENT:${EVENTS.USER_CONNECTED}] User "${data.username}" connected on socket ${data.socketId} at ${data.timestamp}`);
  });

  appEvents.on(EVENTS.NOTE_CREATED, (data) => {
    appEvents.recordActivity(data);
    log(`[EVENT:${EVENTS.NOTE_CREATED}] Note "${data.title}" (${data.noteId}) created by user ${data.userId} at ${data.timestamp}`);
  });

  appEvents.on(EVENTS.NOTE_UPDATED, (data) => {
    appEvents.recordActivity(data);
    log(`[EVENT:${EVENTS.NOTE_UPDATED}] Note ${data.noteId} updated by user ${data.userId} at ${data.timestamp}`);
  });

  appEvents.on(EVENTS.NOTE_DELETED, (data) => {
    appEvents.recordActivity(data);
    log(`[EVENT:${EVENTS.NOTE_DELETED}] Note ${data.noteId} deleted by user ${data.userId} at ${data.timestamp}`);
  });

  appEvents.on(EVENTS.MESSAGE_SENT, (data) => {
    appEvents.recordActivity(data);
    log(`[EVENT:${EVENTS.MESSAGE_SENT}] Message ${data.messageId} sent by "${data.username}" in room "${data.room}" at ${data.timestamp}`);
  });

  appEvents.on(EVENTS.USER_DISCONNECTED, (data) => {
    appEvents.recordActivity(data);
    log(`[EVENT:${EVENTS.USER_DISCONNECTED}] User "${data.username}" disconnected (${data.reason || 'client disconnect'}) at ${data.timestamp}`);
  });

  listenersRegistered = true;
}

module.exports = { registerEventListeners };
