const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const env = require('./config/env');
const { dbUp } = require('./config/db');
const { errorHandler, notFoundHandler } = require('./middleware/errorHandler');

const authRoutes = require('./routes/authRoutes');
const executeRoutes = require('./routes/executeRoutes');
const collectionRoutes = require('./routes/collectionRoutes');
const requestRoutes = require('./routes/requestRoutes');
const historyRoutes = require('./routes/historyRoutes');

const app = express();

app.set('trust proxy', 1);
app.use(helmet());
const corsOrigins = env.corsOrigin.split(',').map((s) => s.trim());
// "*" means allow any origin; a comma list is matched exactly.
app.use(cors({ origin: corsOrigins.includes('*') ? true : corsOrigins, credentials: false }));
app.use(express.json({ limit: '200kb' }));

// Health check (NFR-05): 200 when API and DB are up, 503 when the DB is down.
app.get('/api/health', (_req, res) => {
  const db = dbUp() ? 'up' : 'down';
  res.status(db === 'up' ? 200 : 503).json({ status: 'ok', db });
});

app.use('/api/auth', authRoutes);
app.use('/api/execute', executeRoutes);
app.use('/api/collections', collectionRoutes);
app.use('/api/requests', requestRoutes);
app.use('/api/history', historyRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
