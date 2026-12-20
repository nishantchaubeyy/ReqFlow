const mongoose = require('mongoose');
const env = require('./env');

mongoose.set('strictQuery', true);

async function connectDB() {
  await mongoose.connect(env.mongoUri);
  return mongoose.connection;
}

function dbUp() {
  return mongoose.connection.readyState === 1;
}

module.exports = { connectDB, dbUp, mongoose };
