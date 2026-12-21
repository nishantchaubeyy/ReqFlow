require('dotenv').config();

const env = {
  port: Number(process.env.PORT) || 5000,
  mongoUri: process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/reqflow',
  jwtSecret: process.env.JWT_SECRET || 'dev-only-secret-change-me',
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  nodeEnv: process.env.NODE_ENV || 'development',
  // Set SERVE_CLIENT=0 to keep the API-only behaviour even if client/dist exists.
  serveClient: process.env.SERVE_CLIENT !== '0',
  jwtExpiresIn: '1h',
};

module.exports = env;
