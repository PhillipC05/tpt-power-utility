import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import dotenv from 'dotenv';
import { createServer } from 'http';
import { connectDB } from './config/database';
import { authenticateToken } from './middleware/auth';
import { apiRateLimit } from './middleware/rateLimit';
import { initializeSocket } from './socket';
import { connectionManager } from './services/ConnectionManager';
import authRoutes from './routes/auth';
import assetRoutes from './routes/assets';
import monitoringRoutes from './routes/monitoring';
import maintenanceRoutes from './routes/maintenance';
import auditRoutes from './routes/audit';
import reportRoutes from './routes/reports';
import generationRoutes from './routes/generation';
import connectorRoutes from './routes/connectors';
import safetyNotificationRoutes from './routes/safetyNotifications';

dotenv.config();

// Environment variable validation
function validateEnvironmentVariables(): void {
  const requiredVars = [
    'DB_HOST',
    'DB_PORT',
    'DB_NAME',
    'DB_USER',
    'DB_PASSWORD',
    'JWT_SECRET',
    'PORT',
    'NODE_ENV',
    'CORS_ORIGIN'
  ];

  const missingVars: string[] = [];
  const invalidVars: string[] = [];

  for (const varName of requiredVars) {
    const value = process.env[varName];
    if (!value || value.trim() === '') {
      missingVars.push(varName);
    }
  }

  // Special validation for JWT_SECRET
  if (process.env.JWT_SECRET === 'secret' || process.env.JWT_SECRET === 'your-secret-key') {
    invalidVars.push('JWT_SECRET (cannot use default value)');
  }

  if (missingVars.length > 0 || invalidVars.length > 0) {
    console.error('❌ Environment variable validation failed:');
    if (missingVars.length > 0) {
      console.error(`Missing required variables: ${missingVars.join(', ')}`);
    }
    if (invalidVars.length > 0) {
      console.error(`Invalid variables: ${invalidVars.join(', ')}`);
    }
    console.error('\nPlease check your .env file and ensure all required variables are set.');
    console.error('Refer to .env.example for the required format.');
    process.exit(1);
  }

  console.log('✅ Environment variables validated successfully');
}

validateEnvironmentVariables();

const app = express();
const server = createServer(app);
const PORT = process.env.PORT || 5000;

// Initialize Socket.IO
const io = initializeSocket(server);

// CORS configuration
const corsOptions = {
  origin: process.env.CORS_ORIGIN?.split(',') || ['http://localhost:3000'],
  credentials: true,
  optionsSuccessStatus: 200
};

// Middleware
app.use(helmet({
  crossOriginResourcePolicy: { policy: "cross-origin" }
}));
app.use(cors(corsOptions));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Rate limiting
app.use('/api/', apiRateLimit);

// Database connection
connectDB();

// Initialize Connection Manager
connectionManager.initialize().catch(err => {
  console.error('Failed to initialize ConnectionManager:', err);
});

// Make io available to routes
app.set('io', io);

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/assets', authenticateToken, assetRoutes);
app.use('/api/monitoring', authenticateToken, monitoringRoutes);
app.use('/api/maintenance', authenticateToken, maintenanceRoutes);
app.use('/api/audit', authenticateToken, auditRoutes);
app.use('/api/reports', authenticateToken, reportRoutes);
app.use('/api/generation', authenticateToken, generationRoutes);
app.use('/api/connectors', authenticateToken, connectorRoutes);
app.use('/api', authenticateToken, safetyNotificationRoutes);

// Health check
app.get('/health', (req, res) => {
  res.json({
    status: 'OK',
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV
  });
});

// Error handling middleware
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  console.error(err.stack);
  res.status(500).json({
    message: 'Something went wrong!',
    error: process.env.NODE_ENV === 'development' ? err.message : {}
  });
});

server.listen(PORT, () => {
  console.log(`Server running on port ${PORT} in ${process.env.NODE_ENV} mode`);
});
