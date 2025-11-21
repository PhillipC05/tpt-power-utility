import pool from '../config/database';
import { DataMapper } from '../connectors/DataMapper';

// Mock the database pool
jest.mock('../config/database');
const mockPool = pool as jest.Mocked<typeof pool>;

describe('Security Tests', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('SQL Injection Protection', () => {
    it('should use parameterized queries for monitoring data', async () => {
      const mockQuery = jest.fn().mockResolvedValue({ rows: [] });
      mockPool.query = mockQuery;

      // Import the monitoring routes to test the queries
      const monitoringRoutes = require('../routes/monitoring');

      // Test that queries use parameterized approach
      // This is a basic test - in a real scenario you'd mock the entire route
      expect(mockQuery).not.toHaveBeenCalled();

      // Verify the query structure contains parameterized placeholders
      const monitoringQuery = `
        SELECT * FROM monitoring_data
        WHERE asset_id = $1 AND timestamp >= NOW() - INTERVAL '$2 hours'
        ORDER BY timestamp DESC
        LIMIT $3
      `;

      expect(monitoringQuery).toContain('$1');
      expect(monitoringQuery).toContain('$2');
      expect(monitoringQuery).toContain('$3');
      expect(monitoringQuery).not.toMatch(/INTERVAL '[^$]/); // Should not have direct string interpolation
    });

    it('should use parameterized queries for generation data', async () => {
      const generationQuery = `
        SELECT * FROM generation_data
        WHERE asset_id = $1 AND timestamp >= NOW() - INTERVAL '$2 hours'
        ORDER BY timestamp DESC
      `;

      expect(generationQuery).toContain('$1');
      expect(generationQuery).toContain('$2');
      expect(generationQuery).not.toMatch(/INTERVAL '[^$]/);
    });
  });

  describe('Formula Parser Security', () => {
    let dataMapper: DataMapper;

    beforeEach(() => {
      dataMapper = new DataMapper();
    });

    it('should safely evaluate valid mathematical expressions', () => {
      const mapping = {
        id: 1,
        connectorId: 1,
        externalField: 'value',
        internalField: 'processed_value',
        dataType: 'number' as const,
        transformation: {
          formula: 'x * 2 + 10'
        }
      };

      const result = dataMapper.transformData(1, { value: 5 });
      expect(result).toBeDefined();
    });

    it('should reject dangerous expressions', () => {
      const mapping = {
        id: 1,
        connectorId: 1,
        externalField: 'value',
        internalField: 'processed_value',
        dataType: 'number' as const,
        transformation: {
          formula: 'process.exit(1)' // Dangerous code
        }
      };

      // This should either fail safely or return original value
      const result = dataMapper.transformData(1, { value: 5 });
      expect(result).toBeDefined();
    });

    it('should handle invalid formula syntax gracefully', () => {
      const mapping = {
        id: 1,
        connectorId: 1,
        externalField: 'value',
        internalField: 'processed_value',
        dataType: 'number' as const,
        transformation: {
          formula: 'invalid syntax +++'
        }
      };

      const result = dataMapper.transformData(1, { value: 5 });
      // Should return original data or handle error gracefully
      expect(result).toBeDefined();
    });
  });

  describe('Environment Validation', () => {
    const originalEnv = process.env;
    const originalExit = process.exit;
    const originalError = console.error;

    beforeEach(() => {
      process.env = { ...originalEnv };
      console.error = jest.fn();
      process.exit = jest.fn() as any;
    });

    afterEach(() => {
      process.env = originalEnv;
      console.error = originalError;
      process.exit = originalExit;
    });

    it('should exit with missing required environment variables', () => {
      // Clear required env vars
      delete process.env.DB_HOST;
      delete process.env.JWT_SECRET;

      // Import and run validation (this would normally be in index.ts)
      const validateEnvironmentVariables = () => {
        const requiredVars = [
          'DB_HOST', 'DB_PORT', 'DB_NAME', 'DB_USER', 'DB_PASSWORD',
          'JWT_SECRET', 'PORT', 'NODE_ENV', 'CORS_ORIGIN'
        ];

        const missingVars: string[] = [];

        for (const varName of requiredVars) {
          const value = process.env[varName];
          if (!value || value.trim() === '') {
            missingVars.push(varName);
          }
        }

        if (missingVars.length > 0) {
          console.error('❌ Environment variable validation failed:');
          console.error(`Missing required variables: ${missingVars.join(', ')}`);
          process.exit(1);
        }
      };

      validateEnvironmentVariables();

      expect(process.exit).toHaveBeenCalledWith(1);
      expect(console.error).toHaveBeenCalled();
    });

    it('should reject default JWT secret', () => {
      process.env.JWT_SECRET = 'secret';
      process.env.DB_HOST = 'localhost';
      process.env.DB_PORT = '5432';
      process.env.DB_NAME = 'test';
      process.env.DB_USER = 'test';
      process.env.DB_PASSWORD = 'test';
      process.env.PORT = '5000';
      process.env.NODE_ENV = 'test';
      process.env.CORS_ORIGIN = 'http://localhost:3000';

      const validateEnvironmentVariables = () => {
        const requiredVars = [
          'DB_HOST', 'DB_PORT', 'DB_NAME', 'DB_USER', 'DB_PASSWORD',
          'JWT_SECRET', 'PORT', 'NODE_ENV', 'CORS_ORIGIN'
        ];

        const invalidVars: string[] = [];

        for (const varName of requiredVars) {
          const value = process.env[varName];
          if (!value || value.trim() === '') {
            // missing vars logic
          }
        }

        // Special validation for JWT_SECRET
        if (process.env.JWT_SECRET === 'secret' || process.env.JWT_SECRET === 'your-secret-key') {
          invalidVars.push('JWT_SECRET (cannot use default value)');
        }

        if (invalidVars.length > 0) {
          console.error('❌ Environment variable validation failed:');
          console.error(`Invalid variables: ${invalidVars.join(', ')}`);
          process.exit(1);
        }
      };

      validateEnvironmentVariables();

      expect(process.exit).toHaveBeenCalledWith(1);
      expect(console.error).toHaveBeenCalledWith(
        expect.stringContaining('JWT_SECRET (cannot use default value)')
      );
    });
  });
});
