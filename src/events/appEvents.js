const EventEmitter = require('events');

/**
 * Central application event names for domain and real-time activities.
 */
const EVENTS = Object.freeze({
  USER_REGISTERED: 'user:registered',
  USER_LOGGED_IN: 'user:logged_in',
  USER_CONNECTED: 'user:connected',
  USER_DISCONNECTED: 'user:disconnected',
  NOTE_CREATED: 'note:created',
  NOTE_UPDATED: 'note:updated',
  NOTE_DELETED: 'note:deleted',
  MESSAGE_SENT: 'message:sent',
});

/**
 * Application-wide EventEmitter implementing event-driven architecture
 * across authentication, notes, and real-time chat operations.
 */
class ApplicationEventBus extends EventEmitter {
  constructor() {
    super();
    this.setMaxListeners(30);
    this.activityLog = [];
  }

  /**
   * Emits an application event with a standardized timestamped payload.
   * @param {string} eventName
   * @param {object} [payload={}]
   */
  publish(eventName, payload = {}) {
    const eventRecord = {
      event: eventName,
      timestamp: new Date().toISOString(),
      ...payload,
    };
    this.emit(eventName, eventRecord);
    return eventRecord;
  }

  recordActivity(entry) {
    this.activityLog.push(entry);
    // Cap in-memory audit buffer to avoid unbounded growth in long-running processes.
    if (this.activityLog.length > 500) {
      this.activityLog.shift();
    }
  }

  getRecentActivity(limit = 50) {
    return this.activityLog.slice(-limit);
  }

  clearActivity() {
    this.activityLog.length = 0;
  }
}

const appEvents = new ApplicationEventBus();

module.exports = {
  EVENTS,
  appEvents,
  ApplicationEventBus,
};
