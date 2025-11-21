import { Server as HTTPServer } from 'http';
import { Server as SocketServer } from 'socket.io';
import jwt from 'jsonwebtoken';
import pool from './config/database';

export const initializeSocket = (server: HTTPServer) => {
  const io = new SocketServer(server, {
    cors: {
      origin: process.env.CORS_ORIGIN?.split(',') || ['http://localhost:3000'],
      credentials: true
    }
  });

  // Middleware for authentication
  io.use((socket, next) => {
    const token = socket.handshake.auth.token;
    if (!token) {
      return next(new Error('Authentication error'));
    }

    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET || 'secret') as any;
      socket.data.user = decoded;
      next();
    } catch (err) {
      next(new Error('Authentication error'));
    }
  });

  io.on('connection', (socket) => {
    console.log(`User ${socket.data.user.id} connected`);

    // Join asset-specific rooms
    socket.on('join-asset', (assetId: string) => {
      socket.join(`asset-${assetId}`);
      console.log(`User ${socket.data.user.id} joined asset-${assetId}`);
    });

    socket.on('leave-asset', (assetId: string) => {
      socket.leave(`asset-${assetId}`);
      console.log(`User ${socket.data.user.id} left asset-${assetId}`);
    });

    // Join alert notifications
    socket.on('join-alerts', () => {
      socket.join('alerts');
      console.log(`User ${socket.data.user.id} joined alerts`);
    });

    socket.on('leave-alerts', () => {
      socket.leave('alerts');
      console.log(`User ${socket.data.user.id} left alerts`);
    });

    socket.on('disconnect', () => {
      console.log(`User ${socket.data.user.id} disconnected`);
    });
  });

  return io;
};

// Function to emit real-time updates
export const emitMonitoringData = (io: SocketServer, assetId: string, data: any) => {
  io.to(`asset-${assetId}`).emit('monitoring-data', {
    assetId,
    data,
    timestamp: new Date()
  });
};

export const emitAlert = (io: SocketServer, alert: any) => {
  io.to('alerts').emit('new-alert', alert);
  io.to(`asset-${alert.asset_id}`).emit('asset-alert', alert);
};

export const emitAssetUpdate = (io: SocketServer, assetId: string, update: any) => {
  io.to(`asset-${assetId}`).emit('asset-update', {
    assetId,
    update,
    timestamp: new Date()
  });
};
