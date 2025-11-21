# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is a full-stack Power Utility Management System for managing power infrastructure (substations, transformers, generation assets) with real-time monitoring, alerts, and analytics. The system features a pluggable connector architecture for integrating with external data sources (REST APIs, MQTT, Modbus, OPC UA, databases).

**Tech Stack:**
- **Backend:** Node.js, Express, TypeScript, PostgreSQL, Socket.IO
- **Frontend:** React, TypeScript, Material-UI, Vite
- **Database:** PostgreSQL with comprehensive schema for assets, monitoring, generation, connectors
- **Real-time:** Socket.IO for live monitoring data updates
- **Authentication:** JWT with bcrypt

## Development Commands

### Backend (from `backend/` directory)

```bash
# Install dependencies
npm install

# Development with auto-reload
npm run dev

# Build TypeScript to JavaScript
npm run build

# Production mode
npm start
```

### Frontend (from `frontend/` directory)

```bash
# Install dependencies
npm install

# Development server with Vite
npm run dev

# Production build
npm run build

# Run tests with Vitest
npm test

# Preview production build
npm preview
```

### Docker Development

```bash
# Start all services (PostgreSQL, backend, frontend)
docker-compose up --build

# Stop all services
docker-compose down

# View logs
docker-compose logs -f [service_name]
```

The Docker setup automatically initializes the database schema from `backend/database/schema.sql`.

## Architecture

### Backend Structure

**Entry Point:** `backend/src/index.ts`
- Initializes Express server with Socket.IO
- Configures middleware (Helmet, CORS, rate limiting)
- Registers all routes with JWT authentication (except `/api/auth`)
- Initializes ConnectionManager for external data connectors
- Makes Socket.IO instance available to routes via `app.set('io', io)`

**Key Services:**
- **ConnectionManager** (`src/services/ConnectionManager.ts`): Singleton service that manages all connector instances. Loads connectors from database on startup, handles lifecycle (start/stop/restart), processes incoming data through DataMapper, saves to monitoring_data table, and emits real-time updates via Socket.IO.
- **Socket.IO** (`src/socket.ts`): Real-time communication for monitoring data updates. Clients can join room `monitoring:${assetId}` to receive updates for specific assets.

**Connector Architecture:**
All connectors extend `BaseConnector` class and follow a common pattern:
- **BaseConnector** (`src/connectors/BaseConnector.ts`): Abstract base class defining lifecycle methods (start/stop/restart), event emission (data, error, status-changed, log), and common configuration handling.
- **Available Connectors:** RESTConnector, MQTTConnector, ModbusConnector, OPCUAConnector, DatabaseConnector (all in `src/connectors/`)
- **DataMapper** (`src/connectors/DataMapper.ts`): Transforms external data formats to internal monitoring_data schema using mappings from data_mappings table.
- **Registry** (`src/connectors/index.ts`): Maps connector type names to connector classes for dynamic instantiation.

**Connector Flow:**
1. ConnectionManager loads enabled connectors from database on startup
2. Creates instances using connectorRegistry based on connector type
3. Loads data mappings for each connector from data_mappings table
4. Sets up event listeners for data/error/status events
5. When connector emits 'data', ConnectionManager transforms it via DataMapper
6. Saves transformed data to monitoring_data table
7. Emits real-time update via Socket.IO to subscribed clients

**Routes & Controllers:**
- Each route file (`src/routes/*.ts`) maps HTTP endpoints to controller functions
- Controllers (`src/controllers/*.ts`) contain business logic
- All routes except `/api/auth/*` require JWT authentication via `authenticateToken` middleware
- Authentication middleware extracts user from JWT and attaches to `req.user`

### Frontend Structure

**Entry Point:** `frontend/src/index.tsx` → `App.tsx`

**Context Providers (wrap entire app):**
- **AuthContext** (`src/contexts/AuthContext.tsx`): Manages authentication state, login/logout, token storage in localStorage
- **SocketContext** (`src/contexts/SocketContext.tsx`): Manages Socket.IO connection, automatically connects when authenticated, provides socket instance to components
- **ThemeContext** (`src/contexts/ThemeContext.tsx`): Material-UI theme customization

**Routing:**
- React Router v7 with nested routes
- `/login` → Public login page
- `/` → PrivateRoute wrapper → Layout (navigation + sidebar)
  - `/dashboard` → DashboardPage (system overview)
  - `/assets` → AssetsPage (asset management CRUD)
  - `/map` → MapPage (geographical asset visualization with Leaflet)
  - `/monitoring` → MonitoringPage (real-time monitoring data)
  - `/reports` → ReportsPage (analytics and reports)
  - Generation routes for power generation management

**Component Organization:**
- `src/pages/`: Page-level components (one per route)
- `src/components/`: Reusable UI components (Layout, PrivateRoute, etc.)
- `src/services/`: API service layer using axios
- `src/types/`: TypeScript type definitions
- `src/utils/`: Utility functions

**Real-time Data Pattern:**
Components subscribe to Socket.IO events in useEffect:
```typescript
useEffect(() => {
  socket.emit('join-monitoring', assetId);
  socket.on('monitoring-update', handleUpdate);
  return () => {
    socket.emit('leave-monitoring', assetId);
    socket.off('monitoring-update', handleUpdate);
  };
}, [assetId]);
```

### Database Schema

**Core Tables:**
- **users:** User accounts with role-based access
- **assets:** All infrastructure components (type: substation, transformer, line, generator)
- **monitoring_data:** Time-series monitoring data (voltage, current, power, temperature, status)
- **alerts:** System alerts (type, severity, status)
- **maintenance:** Maintenance scheduling and tracking

**Generation-Specific Tables:**
- **generation_assets:** Extends assets with generation-specific attributes (capacity_mw, fuel_type, efficiency, ramp_rate, emissions_factors)
- **generation_data:** Time-series generation data (power_output_mw, fuel_consumption, efficiency, operating_mode)
- **fuel_inventory:** Fuel stock tracking with min/max/reorder points
- **fuel_consumption:** Historical fuel consumption records
- **generation_forecast:** Forecasted vs actual generation data

**Connector Tables:**
- **connector_types:** Available connector implementations (REST, MQTT, Modbus, OPC UA, Database)
- **connectors:** Configured connector instances with config JSON and status
- **data_mappings:** Field transformations (external_field → internal_field with transformation rules)
- **connector_logs:** Connector activity logs

**Indexes:** Optimized for common queries on asset_id, timestamp, status, severity

## Environment Configuration

### Backend `.env`

```env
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

### Frontend `.env`

```env
REACT_APP_API_URL=http://localhost:5000/api
```

## Database Management

### Initialize Database Schema

```bash
# Connect to PostgreSQL and run schema
psql -U postgres -d power_utility -f backend/database/schema.sql

# Or via Docker (automatically done on first start)
docker-compose up db
```

The schema includes:
- Sample users (admin@powerutility.com, operator@powerutility.com, password: "password")
- Sample assets (substations, transformers, generators)
- Sample generation assets (steam, gas, solar, wind, hydro)
- Connector types (REST, MQTT, Modbus, OPC UA, Database)

## Security Considerations

### Safe Formula Evaluation

**NEVER use `eval()` or `Function()` constructors** for user-provided mathematical expressions. This system uses the `expr-eval` library for safe formula evaluation.

**Formula Security Implementation:**
- **Location**: `backend/src/connectors/DataMapper.ts` - `applyTransformation()` method
- **Library**: `expr-eval` v2.0.2 (safe mathematical expression parser)
- **Variable**: Use `x` as the input value variable
- **Validation**: Multiple security layers prevent code injection

**Security Validation Rules:**
- Blocks dangerous JavaScript: `eval`, `require`, `process`, `global`, `window`, etc.
- Blocks HTML/script tags and event handlers
- Allows only mathematical characters: `+`, `-`, `*`, `/`, `^`, `%`, `(`, `)`, `.`, `,`, `x`, spaces
- Validates balanced parentheses
- Whitelists mathematical functions only

**Formula Examples:**
- Safe: `x * 2 + 5`, `(x + 10) / 100`, `sin(x) * 2`
- Dangerous (blocked): `eval('malicious')`, `require('fs')`, `process.exit()`

**Error Handling:** Invalid formulas log warnings and preserve original values rather than crashing the system.

## Key Development Patterns

### Adding a New Connector Type

1. Create connector class in `backend/src/connectors/` extending `BaseConnector`
2. Implement `connect()`, `disconnect()`, `fetchData()` methods
3. Emit 'data' events with `DataPoint` objects
4. Register in `backend/src/connectors/index.ts` connectorRegistry
5. Add connector type to database via SQL or API

### Adding a New API Endpoint

1. Create controller function in `backend/src/controllers/`
2. Add route in `backend/src/routes/`
3. Apply authentication middleware if needed: `router.get('/path', authenticateToken, controller)`
4. Create API service function in `frontend/src/services/`
5. Use in components with proper error handling

### Adding Real-time Updates

1. Backend: Get io instance from request: `const io = req.app.get('io')`
2. Emit to specific room: `io.to('monitoring:123').emit('monitoring-update', data)`
3. Frontend: Subscribe in component useEffect with cleanup
4. Join/leave rooms appropriately to avoid memory leaks

## API Authentication

All API endpoints except `/api/auth/login` and `/api/auth/register` require JWT authentication:

```typescript
// Include token in Authorization header
headers: {
  'Authorization': `Bearer ${token}`
}
```

The `authenticateToken` middleware extracts and verifies the JWT, attaching `req.user` with user details.

## Common Gotchas

- **Socket.IO connections**: Frontend SocketContext only connects when user is authenticated. Check AuthContext state before using socket.
- **Connector lifecycle**: ConnectionManager auto-starts enabled connectors on initialization. Manual start/stop via API updates database status.
- **Data mappings**: Must be configured in data_mappings table for connectors to transform external data correctly. Missing mappings will result in null values.
- **CORS**: Backend CORS_ORIGIN must include frontend URL. Docker setup handles this automatically.
- **TypeScript builds**: Backend must run `npm run build` before `npm start` in production. Development uses ts-node.
- **Database initialization**: Schema must be run before first backend start. Docker handles this automatically.
