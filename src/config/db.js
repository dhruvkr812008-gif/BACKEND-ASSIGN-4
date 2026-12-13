const mongoose = require('mongoose');

/**
 * Establishes a MongoDB connection using Mongoose.
 * @param {string} mongodbUri
 */
async function connectDB(mongodbUri) {
  if (!mongodbUri || !mongodbUri.trim()) {
    throw new Error('MongoDB connection URI is required');
  }

  mongoose.set('strictQuery', true);
  await mongoose.connect(mongodbUri);
  return mongoose.connection;
}

/**
 * Gracefully closes the active MongoDB connection.
 */
async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

module.exports = { connectDB, disconnectDB };
