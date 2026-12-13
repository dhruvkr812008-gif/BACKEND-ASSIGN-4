const http = require('http');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

let mongoServer;

/**
 * Configures required test environment variables and boots an in-memory MongoDB instance.
 */
async function setupTestDatabase() {
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET = 'test_jwt_secret_key_for_lab4_verification';
  process.env.JWT_EXPIRES_IN = '1h';
  process.env.BCRYPT_SALT_ROUNDS = '4';

  mongoServer = await MongoMemoryServer.create();
  const uri = mongoServer.getUri();
  process.env.MONGODB_URI = uri;

  mongoose.set('strictQuery', true);
  await mongoose.connect(uri);
}

/**
 * Clears all collections between test cases.
 */
async function clearTestDatabase() {
  const { collections } = mongoose.connection;
  await Promise.all(Object.values(collections).map((collection) => collection.deleteMany({})));
}

/**
 * Closes Mongoose connection and stops the in-memory MongoDB server.
 */
async function teardownTestDatabase() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  if (mongoServer) {
    await mongoServer.stop();
    mongoServer = null;
  }
}

/**
 * Starts an HTTP server + Socket.IO server on an ephemeral port for integration tests.
 */
async function startTestServer(createApp, initializeSocketServer) {
  const app = createApp();
  const httpServer = http.createServer(app);
  const io = initializeSocketServer(httpServer);

  await new Promise((resolve) => {
    httpServer.listen(0, '127.0.0.1', resolve);
  });

  const { port } = httpServer.address();
  return {
    app,
    httpServer,
    io,
    baseUrl: `http://127.0.0.1:${port}`,
    async close() {
      io.close();
      await new Promise((resolve) => httpServer.close(resolve));
    },
  };
}

module.exports = {
  setupTestDatabase,
  clearTestDatabase,
  teardownTestDatabase,
  startTestServer,
};
