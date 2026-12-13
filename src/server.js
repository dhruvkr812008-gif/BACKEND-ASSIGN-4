const http = require('http');
const { getEnvConfig } = require('./config/env');
const { connectDB, disconnectDB } = require('./config/db');
const { createApp } = require('./app');
const { initializeSocketServer } = require('./socket/chatSocket');

async function startServer() {
  const env = getEnvConfig();

  await connectDB(env.mongodbUri);
  console.log('Connected to MongoDB');

  const app = createApp({ corsOrigin: env.corsOrigin });
  const httpServer = http.createServer(app);
  const io = initializeSocketServer(httpServer, { corsOrigin: env.corsOrigin });

  httpServer.listen(env.port, () => {
    console.log(`Server listening on port ${env.port} (${env.nodeEnv})`);
  });

  const shutdown = async (signal) => {
    console.log(`${signal} received. Shutting down gracefully...`);
    io.close();
    httpServer.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

if (require.main === module) {
  startServer().catch((err) => {
    console.error('Failed to start server:', err.message);
    process.exit(1);
  });
}

module.exports = { startServer };
