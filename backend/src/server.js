import 'dotenv/config';
import express from 'express';
import http from 'http';
import { Server as SocketIOServer } from 'socket.io';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import rateLimit from 'express-rate-limit';
import mongoSanitize from 'express-mongo-sanitize';
import jwt from 'jsonwebtoken';
import { connectDB } from './config/db.js';
import { getJwtSecret } from './config/jwt.js';
import { User } from './models/User.js';

// Route imports
import authRoutes from './routes/authRoutes.js';
import shopRoutes from './routes/shopRoutes.js';
import routeRoutes from './routes/routeRoutes.js';
import productRoutes from './routes/productRoutes.js';
import orderRoutes from './routes/orderRoutes.js';
import paymentRoutes from './routes/paymentRoutes.js';
import visitRoutes from './routes/visitRoutes.js';
import callingSheetRoutes from './routes/callingSheetRoutes.js';
import uploadRoutes from './routes/uploadRoutes.js';
import imageRoutes from './routes/imageRoutes.js';
import categoryRoutes from './routes/categoryRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import { Media } from './models/Media.js';

const app = express();
const server = http.createServer(app);

// Trust first proxy for cloud platforms (Render, AWS, DigitalOcean)
app.set('trust proxy', 1);

const configuredOrigins = (process.env.CORS_ORIGIN || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

const isAllowedOrigin = (origin, hostHeader) => {
  if (!origin) return true; // Mobile apps, curl, same-origin GETs
  if (configuredOrigins.includes(origin)) return true;
  if (hostHeader) {
    try {
      const parsed = new URL(origin);
      if (parsed.host === hostHeader) return true;
    } catch {
      return false;
    }
  }
  if (process.env.NODE_ENV !== 'production') {
    if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) {
      return true;
    }
  }
  return false;
};

// Socket.io for Real-Time Warehouse Alerts
const io = new SocketIOServer(server, {
  cors: {
    origin: (origin, callback) => {
      if (isAllowedOrigin(origin, null) || configuredOrigins.length === 0) {
        return callback(null, true);
      }
      return callback(new Error('Origin not allowed by Socket.io CORS'));
    },
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'],
  },
  allowRequest: (req, callback) => {
    const origin = req.headers.origin;
    const host = req.headers.host;
    callback(null, isAllowedOrigin(origin, host));
  },
});

app.set('io', io);

// Authenticate Socket.io connections via JWT
io.use(async (socket, next) => {
  try {
    const rawAuth =
      socket.handshake.auth?.token ||
      socket.handshake.headers?.authorization ||
      '';
    const token = rawAuth.startsWith('Bearer ') ? rawAuth.slice(7) : rawAuth;

    if (!token) {
      return next(new Error('Authentication token required'));
    }

    const decoded = jwt.verify(token, getJwtSecret());
    const user = await User.findById(decoded.id).select('-password');
    if (!user || !user.isActive) {
      return next(new Error('User unauthorized or inactive'));
    }

    socket.user = user;
    next();
  } catch (err) {
    next(new Error('Invalid authentication token'));
  }
});

// Enterprise Security Headers
app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

// High-throughput GZIP compression for 2,000+ catalog scaling
app.use(compression());

// NoSQL Query Injection Sanitization
app.use(mongoSanitize());

// CORS Middleware (same-origin, native mobile, and configured origins)
app.use(
  cors((req, callback) => {
    const origin = req.headers.origin;
    const host = req.get('host');
    if (isAllowedOrigin(origin, host)) {
      callback(null, { origin: true, credentials: true });
    } else {
      callback(new Error(`Origin ${origin} not allowed by CORS`));
    }
  })
);
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Enterprise Rate Limiting for Security
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 30, // 30 login attempts per 15 min per IP
  message: { success: false, message: 'Too many login attempts. Please try again in 15 minutes.' },
  standardHeaders: true,
  legacyHeaders: false,
});

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 2000, // 2000 requests per 15 min per IP for active field teams
  message: { success: false, message: 'Too many requests from this device. Please try again shortly.' },
  standardHeaders: true,
  legacyHeaders: false,
});

app.use('/api/auth/login', authLimiter);
app.use('/api/', apiLimiter);

import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CLIENT_DIST = path.join(__dirname, '../../admin-client/dist');
const UPLOADS_DIR = path.join(__dirname, '../uploads');

if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

// Serve uploaded product and receipt photos (Disk first, then MongoDB persistent fallback)
app.get('/uploads/:filename', async (req, res, next) => {
  const filePath = path.join(UPLOADS_DIR, req.params.filename);
  if (fs.existsSync(filePath)) {
    return res.sendFile(filePath);
  }

  // If wiped from ephemeral disk (e.g. on Render), look up in MongoDB
  try {
    const media = await Media.findOne({ filename: req.params.filename });
    if (media && media.data) {
      let buffer = null;
      if (Buffer.isBuffer(media.data)) {
        if (
          (media.data[0] === 0xff && media.data[1] === 0xd8) ||
          (media.data[0] === 0x89 && media.data[1] === 0x50) ||
          (media.data[0] === 0x47 && media.data[1] === 0x49) ||
          (media.data[0] === 0x52 && media.data[1] === 0x49)
        ) {
          buffer = media.data;
        } else {
          const cleanStr = media.data.toString('utf8').replace(/^data:image\/[a-z]+;base64,/, '');
          buffer = Buffer.from(cleanStr, 'base64');
        }
      } else if (typeof media.data === 'string') {
        const cleanStr = media.data.replace(/^data:image\/[a-z]+;base64,/, '');
        buffer = Buffer.from(cleanStr, 'base64');
      } else {
        buffer = Buffer.from(media.data);
      }

      if (buffer && buffer.length > 0) {
        res.set({
          'Content-Type': media.contentType || 'image/jpeg',
          'Content-Length': buffer.length,
          'Cache-Control': 'public, max-age=31536000, immutable',
        });
        return res.end(buffer);
      }
    }
  } catch (dbErr) {
    console.warn(`Could not fetch MongoDB media for ${req.params.filename}:`, dbErr.message);
  }

  // Not found on disk or DB - return clean 404 instead of serving index.html
  return res.status(404).json({ success: false, message: 'Image not found' });
});

app.use('/uploads', express.static(UPLOADS_DIR));

// Serve compiled Admin CRM & Warehouse web portal
app.use(express.static(CLIENT_DIST));

// Mount Routes
app.use('/api/auth', authRoutes);
app.use('/api/shops', shopRoutes);
app.use('/api/routes', routeRoutes);
app.use('/api/products', productRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/visits', visitRoutes);
app.use('/api/calling-sheet', callingSheetRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api/images', imageRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/notifications', notificationRoutes);

// Socket.io connection logic (authenticated users only)
io.on('connection', (socket) => {
  console.log(`🔌 Client connected to Socket.io: ${socket.id} (${socket.user?.role})`);

  if (socket.user?.role === 'SHOP_OWNER') {
    socket.join('shop_owners');
  }

  socket.on('join:warehouse', () => {
    if (socket.user && (socket.user.role === 'ADMIN' || socket.user.role === 'WAREHOUSE')) {
      socket.join('warehouse');
      console.log(`📦 Socket ${socket.id} joined warehouse room`);
    }
  });

  socket.on('join:shop_owners', () => {
    if (socket.user && socket.user.role === 'SHOP_OWNER') {
      socket.join('shop_owners');
    }
  });

  socket.on('disconnect', () => {
    console.log(`❌ Client disconnected: ${socket.id}`);
  });
});

// Health check
app.get('/api/health', (req, res) => {
  res.json({
    status: 'OK',
    app: 'Wholesale Plumbing & Bathware CRM/ERP API',
    time: new Date(),
    version: '1.0.0',
  });
});

// Single Page Application Fallback (Protect API, uploads, and static assets from returning index.html)
app.get('*', (req, res, next) => {
  if (
    req.path.startsWith('/api') ||
    req.path.startsWith('/uploads') ||
    req.path.startsWith('/socket.io') ||
    /\.(jpg|jpeg|png|webp|gif|svg|ico|css|js|map|json|woff2?|ttf|eot)$/i.test(req.path)
  ) {
    return res.status(404).json({ success: false, message: `Route ${req.originalUrl} not found` });
  }
  res.sendFile(path.join(CLIENT_DIST, 'index.html'));
});


// Global Error Handler
app.use((err, req, res, next) => {
  console.error('Server error:', err);
  res.status(err.status || 500).json({
    success: false,
    message: err.message || 'Internal Server Error',
  });
});

const PORT = process.env.PORT || 5000;

// Initialize Database & Start Server
connectDB().then(() => {
  server.listen(PORT, () => {
    console.log(`\n======================================================`);
    console.log(`🚀 Wholesale Plumbing & Bathware Server Running!`);
    console.log(`🌐 URL: http://localhost:${PORT}`);
    console.log(`📡 Real-time Socket.io active`);
    console.log(`======================================================\n`);
  });
});
