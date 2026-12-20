const app = require('./app');
const env = require('./config/env');
const { connectDB } = require('./config/db');

async function main() {
  try {
    await connectDB();
    console.log('Connected to MongoDB');
  } catch (err) {
    console.error('MongoDB connection failed:', err.message);
    console.error('The API will still start so /api/health can report db: down.');
  }
  app.listen(env.port, () => {
    console.log(`ReqFlow API listening on http://localhost:${env.port}`);
  });
}

main();
