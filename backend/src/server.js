const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');
const http = require('http');
const { Server } = require('socket.io');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const db = require('./config/db');
const { ensureSchema } = require('./config/initDb');
const { initBridgeOnStartup } = require('./services/whatsappWebBridge');
const menuRoutes = require('./routes/menu');
const orderRoutes = require('./routes/orders');
const aiRoutes = require('./routes/ai');
const settingsRoutes = require('./routes/settings');
const logsRoutes = require('./routes/logs');
const inventoryRoutes = require('./routes/inventory');

const app = express();
const server = http.createServer(app);

app.set('trust proxy', 1);

const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
  },
});

app.set('io', io);

app.use(cors());
app.use(express.json({ limit: '10mb' }));

// API Routes
app.use('/api/menu', menuRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/logs', logsRoutes);
app.use('/api/inventory', inventoryRoutes);

// Health check
app.get('/api/health', async (req, res) => {
  try {
    const dialect = await db.getDialect();
    res.json({
      status: 'ok',
      mode: 'counter-pickup',
      database: dialect,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    res.status(500).json({ status: 'error', error: err.message });
  }
});

// Serve production React build when present
const frontendDistDir = path.resolve(__dirname, '../../frontend/dist');
const frontendIndexHtml = path.join(frontendDistDir, 'index.html');
if (fs.existsSync(frontendIndexHtml)) {
  app.use(express.static(frontendDistDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/socket.io')) {
      return next();
    }
    return res.sendFile(frontendIndexHtml);
  });
}

// Socket.IO connection handling
io.on('connection', (socket) => {
  socket.on('join-kitchen', () => {
    socket.join('kitchen');
  });

  socket.on('join-admin', () => {
    socket.join('admin');
  });

  socket.on('join-order', (orderId) => {
    if (orderId) {
      socket.join(`order:${orderId}`);
    }
  });
});

const PORT = Number(process.env.PORT || 3000);

async function startServer() {
  await ensureSchema({ seed: true });
  initBridgeOnStartup();
  const dialect = await db.getDialect();
  server.listen(PORT, () => {
    console.log(`QR Counter System backend running on port ${PORT} (${dialect})`);
  });
}

if (require.main === module) {
  startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}

module.exports = { app, server, startServer };
