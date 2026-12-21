const fs = require('node:fs');
const path = require('node:path');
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

// Single-origin mode: when the built frontend is present (client/dist), serve it
// from this same port so the API and the site share one origin — one URL for the
// whole site (used by the local production script and Cloudflare tunnels).
// On Render the API service has no client/dist, so this block stays inactive.
const clientDist = path.join(__dirname, '..', '..', 'client', 'dist');
if (env.serveClient && fs.existsSync(path.join(clientDist, 'index.html'))) {
  app.use(express.static(clientDist, { index: 'index.html', maxAge: '1h' }));
  // Any non-API path returns the React app shell so client-side routes work.
  app.get(/^\/(?!api(?:\/|$)).*/, (_req, res, next) => {
    res.sendFile(path.join(clientDist, 'index.html'), (err) => {
      if (err) next(err);
    });
  });
}

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
