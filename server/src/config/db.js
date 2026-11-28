const mongoose = require('mongoose');
const config = require('./env');

mongoose.set('strictQuery', true);

let pending = null;

async function connectDB(uri = config.mongoUri) {
  if (mongoose.connection.readyState === 1) return mongoose.connection;
  if (!pending) {
    pending = mongoose
      .connect(uri, { serverSelectionTimeoutMS: 8000, maxPoolSize: 20 })
      .then(() => mongoose.connection)
      .finally(() => {
        pending = null;
      });
  }
  return pending;
}

module.exports = { connectDB };
