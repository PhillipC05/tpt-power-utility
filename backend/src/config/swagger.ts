import swaggerJSDoc from 'swagger-jsdoc';
import swaggerUi from 'swagger-ui-express';

const options = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'TPT Power Utility Management System API',
      version: '1.0.0',
      description: 'API documentation for the Power Utility Management System',
      contact: {
        name: 'API Support',
        email: 'support@tptpower.com'
      },
    },
    servers: [
      {
        url: 'http://localhost:5000',
        description: 'Development server',
      },
      {
        url: 'https://api.tptpower.com',
        description: 'Production server',
      },
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
        },
      },
      schemas: {
        Asset: {
          type: 'object',
          properties: {
            id: { type: 'integer', example: 1 },
            name: { type: 'string', example: 'Main Substation A' },
            type: { type: 'string', example: 'substation', enum: ['substation', 'transformer', 'line', 'generator', 'switchgear'] },
            status: { type: 'string', example: 'active', enum: ['active', 'maintenance', 'offline', 'decommissioned'] },
            location: {
              type: 'object',
              properties: {
                latitude: { type: 'number', format: 'float', example: -36.8485 },
                longitude: { type: 'number', format: 'float', example: 174.7633 },
                address: { type: 'string', example: 'Auckland CBD' }
              }
            },
            specifications: { type: 'object', example: { capacity: '500MVA', voltage: '220kV' } },
            created_at: { type: 'string', format: 'date-time' },
            created_by_name: { type: 'string', example: 'System Administrator' }
          }
        },
        MonitoringData: {
          type: 'object',
          properties: {
            id: { type: 'integer', example: 1 },
            asset_id: { type: 'integer', example: 1 },
            voltage: { type: 'number', format: 'float', example: 220.5 },
            current: { type: 'number', format: 'float', example: 150.2 },
            power: { type: 'number', format: 'float', example: 33.1 },
            temperature: { type: 'number', format: 'float', example: 45.6 },
            status: { type: 'string', example: 'normal', enum: ['normal', 'warning', 'critical'] },
            timestamp: { type: 'string', format: 'date-time' }
          }
        },
        Alert: {
          type: 'object',
          properties: {
            id: { type: 'integer', example: 1 },
            asset_id: { type: 'integer', example: 1 },
            type: { type: 'string', example: 'voltage' },
            message: { type: 'string', example: 'Voltage spike detected' },
            severity: { type: 'string', example: 'high', enum: ['low', 'medium', 'high', 'critical'] },
            status: { type: 'string', example: 'active', enum: ['active', 'acknowledged', 'resolved'] },
            created_at: { type: 'string', format: 'date-time' }
          }
        },
        User: {
          type: 'object',
          properties: {
            id: { type: 'integer', example: 1 },
            email: { type: 'string', format: 'email', example: 'admin@powerutility.com' },
            name: { type: 'string', example: 'System Administrator' },
            role: { type: 'string', example: 'admin', enum: ['admin', 'operator', 'user'] }
          }
        },
        LoginRequest: {
          type: 'object',
          required: ['email', 'password'],
          properties: {
            email: { type: 'string', format: 'email', example: 'admin@powerutility.com' },
            password: { type: 'string', format: 'password', example: 'password123' }
          }
        },
        Error: {
          type: 'object',
          properties: {
            message: { type: 'string', example: 'Error message' },
            error: { type: 'string', example: 'Detailed error description' }
          }
        },
        PaginatedResponse: {
          type: 'object',
          properties: {
            data: { type: 'array', items: { type: 'object' } },
            total: { type: 'integer', example: 100 },
            page: { type: 'integer', example: 1 },
            limit: { type: 'integer', example: 25 },
            totalPages: { type: 'integer', example: 4 }
          }
        }
      }
    },
    security: [
      {
        bearerAuth: []
      }
    ]
  },
  apis: ['./src/routes/*.ts', './src/index.ts'], // Paths to files containing OpenAPI definitions
};

const specs = swaggerJSDoc(options);

export { swaggerUi, specs };
