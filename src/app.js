const path = require('path');
const http = require('http');
const { EventEmitter } = require('events');
const express = require('express');
const { createDb } = require('./db');
const { attachRealtime } = require('./realtime');
const { notFound, errorHandler } = require('./middleware/errorHandler');

function createApp(db = createDb()) {
  const bus = new EventEmitter();
  const app = express();
  app.use(express.json({ limit: '100kb' }));
  
  app.get('/api/health', (req, res) => res.json({ status: 'ok' }));
  app.use('/api', require('./routes/auth')(db));
  app.use('/api', require('./routes/menu')(db));
  app.use('/api', require('./routes/orders')(db, bus));
  app.use('/api', require('./routes/reports')(db));

  app.use('/api', notFound);

  // Serve the built React app (npm run build) for everything that is not /api.
  const dist = path.join(__dirname, '..', 'client', 'dist');
  app.use(express.static(dist));
  app.get('*', (req, res, next) =>
    req.path.startsWith('/socket.io') ? next() : res.sendFile(path.join(dist, 'index.html'), (err) => err && next())
  );

  app.use(errorHandler);

  const server = http.createServer(app);
  const io = attachRealtime(server, db, bus);
  return { app, server, io, bus };
}

module.exports = { createApp };
