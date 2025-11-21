# TPT Power Utility - Development Context

## Project Overview

The TPT Power Utility is a comprehensive and flexible platform for power utilities to manage their infrastructure. It's a full-stack application built with modern technologies that provides:

- **Asset Management**: Track and manage power infrastructure components (substations, transformers, lines, generators)
- **Real-time Monitoring**: Monitor system performance, voltage, current, temperature, and other power metrics
- **Alert System**: Automated alerts for system anomalies and maintenance requirements
- **Reporting & Analytics**: Generate comprehensive reports and performance analytics
- **User Management**: Role-based access control for different utility personnel
- **Responsive UI**: Works on desktop and mobile devices
- **API-First Design**: RESTful APIs for easy integration with existing systems

### Architecture
- **Backend**: Node.js, Express, TypeScript, PostgreSQL
- **Frontend**: React, TypeScript, Material-UI, Vite
- **Database**: PostgreSQL
- **Containerization**: Docker & Docker Compose
- **Authentication**: JWT with bcrypt password hashing

## Directory Structure

```
TPT Power Utility/
├── backend/              # Node.js/Express backend
│   ├── database/         # Database schema and migrations
│   ├── src/             # Backend source code
│   ├── dist/            # Compiled TypeScript files
│   ├── Dockerfile       # Backend Docker configuration
│   ├── package.json     # Backend dependencies and scripts
│   └── ...
├── frontend/            # React/Vite frontend
│   ├── public/          # Static assets
│   ├── src/            # Frontend source code
│   ├── Dockerfile      # Frontend Docker configuration
│   ├── package.json    # Frontend dependencies and scripts
│   └── ...
├── docs/               # Documentation
├── docker-compose.yml  # Multi-service Docker orchestration
├── README.md          # Main project documentation
└── .env.example       # Environment variable examples
```

## Development Environment Setup

### Prerequisites
- Node.js 18+
- PostgreSQL 15+
- Docker & Docker Compose (for containerized deployment)

### Quick Start with Docker
```bash
docker-compose up --build
```
- Frontend: http://localhost:3000
- Backend API: http://localhost:5000
- Database: localhost:5432

### Local Development without Docker

#### Backend
```bash
cd backend
npm install
npm run dev
```

#### Frontend
```bash
cd frontend
npm install
npm run dev
```

## Database Schema

The project uses PostgreSQL with the following main tables:

- `users` - User authentication and authorization
- `assets` - Power infrastructure components (substations, transformers, lines, generators)
- `monitoring_data` - Real-time sensor data (voltage, current, power, temperature)
- `alerts` - System alerts and notifications
- `maintenance` - Maintenance scheduling and tracking
- `generation_assets` - Power generation equipment with capacity and efficiency data
- `generation_data` - Real-time generation metrics
- `fuel_inventory` - Fuel stock management
- `grid_interconnection` - Grid connection details
- `connectors` - Data connector configuration for external systems
- `reports` - Generated reports
- `audit_logs` - System activity tracking

## Key Features

### Asset Management
- Comprehensive tracking of power infrastructure components
- Location tracking with geo coordinates
- Technical specifications storage in JSON format
- Status monitoring (active, maintenance, offline, decommissioned)

### Power Generation Management
- Specialized tables for generation assets (steam, gas, hydro, solar, wind)
- Capacity, efficiency, and emissions tracking
- Fuel consumption monitoring
- Generation forecasting with weather integration

### Monitoring & Alerts
- Real-time data collection from sensors
- Configurable alert thresholds
- Multi-level severity system (low, medium, high, critical)
- Historical data storage and analysis

### Data Integration
- Multiple connector types (REST API, MQTT, Modbus, OPC UA, SQL databases)
- Flexible data mapping for external systems
- Real-time data ingestion capabilities

## Development Practices

### Backend Development
- TypeScript for type safety
- Express.js for API development
- PostgreSQL with JSONB for flexible data storage
- JWT for authentication
- bcrypt for password hashing
- Socket.io for real-time updates
- Environment-based configuration

### Frontend Development
- React 19 with TypeScript
- Material-UI for component library
- React Router for navigation
- Recharts for data visualization
- Leaflet with React-Leaflet for maps
- Axios for API communication
- Vite as build tool

### Security Measures
- Helmet.js for HTTP security headers
- express-rate-limit for rate limiting
- JWT-based authentication
- CORS configuration
- Input validation with express-validator
- Secure password hashing with bcrypt

### Deployment Options
- Docker containerization with multi-stage builds
- DigitalOcean App Platform deployment
- DigitalOcean Droplet deployment
- Self-hosted with PM2 or systemd
- Nginx reverse proxy configuration

## Environment Variables

### Backend (.env)
```
DB_HOST=localhost
DB_PORT=5432
DB_NAME=power_utility
DB_USER=postgres
DB_PASSWORD=password
JWT_SECRET=your_super_secret_jwt_key_here_change_in_production
PORT=5000
NODE_ENV=development
CORS_ORIGIN=http://localhost:3000
```

### Frontend (.env)
```
REACT_APP_API_URL=http://localhost:5000/api
```

## API Endpoints

### Authentication
- `POST /api/auth/register` - Register a new user
- `POST /api/auth/login` - Login user

### Asset Management
- `GET /api/assets` - Get all assets
- `POST /api/assets` - Create new asset
- `PUT /api/assets/:id` - Update asset
- `DELETE /api/assets/:id` - Delete asset

### Monitoring
- `GET /api/monitoring/status/summary` - Get system status summary
- `GET /api/monitoring/alerts` - Get active alerts
- `POST /api/monitoring` - Add monitoring data

### Reports
- `GET /api/reports/utilization` - Asset utilization report
- `GET /api/reports/alerts/summary` - Alert summary report
- `GET /api/reports/performance` - System performance report

## Testing

Backend tests can be run with:
```bash
npm test
```

Frontend tests can be run with:
```bash
npm test
```

## Build Commands

### Backend
```bash
npm run build  # Compiles TypeScript to JavaScript
npm start      # Runs the built application
```

### Frontend
```bash
npm run build  # Creates optimized production build
```

## Documentation References

- Main project documentation is in README.md
- Database schema is in backend/database/schema.sql
- Docker configuration is in docker-compose.yml
- Frontend and backend each have their own package.json with scripts