-- Power Utility Management System Database Schema

-- Users table
CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    email VARCHAR(255) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL,
    name VARCHAR(255) NOT NULL,
    role VARCHAR(50) DEFAULT 'user',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Assets table
CREATE TABLE IF NOT EXISTS assets (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    type VARCHAR(100) NOT NULL, -- transformer, substation, line, generator, etc.
    location JSONB, -- GeoJSON point or detailed location info
    status VARCHAR(50) DEFAULT 'active', -- active, maintenance, offline, decommissioned
    specifications JSONB, -- technical specs as JSON
    maintenance_schedule JSONB, -- maintenance schedule info
    created_by INTEGER REFERENCES users(id),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Monitoring data table
CREATE TABLE IF NOT EXISTS monitoring_data (
    id SERIAL PRIMARY KEY,
    asset_id INTEGER REFERENCES assets(id) ON DELETE CASCADE,
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    voltage DECIMAL(10,2),
    current DECIMAL(10,2),
    power DECIMAL(10,2),
    temperature DECIMAL(5,2),
    status VARCHAR(50) DEFAULT 'normal', -- normal, warning, critical
    alerts JSONB -- array of alert objects
);

-- Alerts table
CREATE TABLE IF NOT EXISTS alerts (
    id SERIAL PRIMARY KEY,
    asset_id INTEGER REFERENCES assets(id) ON DELETE CASCADE,
    type VARCHAR(100) NOT NULL, -- voltage, temperature, maintenance, etc.
    message TEXT NOT NULL,
    severity VARCHAR(20) DEFAULT 'medium', -- low, medium, high, critical
    status VARCHAR(20) DEFAULT 'active', -- active, acknowledged, resolved
    resolved_by INTEGER REFERENCES users(id),
    resolved_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Maintenance table
CREATE TABLE IF NOT EXISTS maintenance (
    id SERIAL PRIMARY KEY,
    asset_id INTEGER REFERENCES assets(id) ON DELETE CASCADE,
    scheduled_date DATE NOT NULL,
    completed_date DATE,
    description TEXT,
    status VARCHAR(50) DEFAULT 'scheduled', -- scheduled, in_progress, completed, cancelled
    priority VARCHAR(20) DEFAULT 'medium', -- low, medium, high, critical
    assigned_to INTEGER REFERENCES users(id),
    notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- User preferences table for notifications
CREATE TABLE IF NOT EXISTS user_preferences (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    phone VARCHAR(20),
    notification_preferences JSONB DEFAULT '{"alerts": true, "maintenance": true, "critical_alerts": true, "high_alerts": true}',
    safety_notification_settings JSONB DEFAULT '{"enabled": true, "critical_incidents": true, "warning_incidents": false, "emergency_shutdowns": true, "notification_methods": ["email"], "quiet_hours": {"start": "22:00", "end": "06:00"}}',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id)
);

-- Safety notification groups (for restricted notifications)
CREATE TABLE IF NOT EXISTS safety_notification_groups (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    incident_types JSONB DEFAULT '["critical", "emergency_shutdown"]', -- types of incidents this group handles
    asset_types JSONB DEFAULT '["all"]', -- asset types this group covers
    severity_levels JSONB DEFAULT '["critical"]', -- severity levels this group handles
    is_restricted BOOLEAN DEFAULT false, -- if true, only specified users get notifications
    created_by INTEGER REFERENCES users(id),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Safety notification group members
CREATE TABLE IF NOT EXISTS safety_group_members (
    id SERIAL PRIMARY KEY,
    group_id INTEGER REFERENCES safety_notification_groups(id) ON DELETE CASCADE,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    role_in_group VARCHAR(100) DEFAULT 'member', -- member, lead, backup
    notification_priority INTEGER DEFAULT 1, -- 1 = primary, 2 = secondary, etc.
    is_active BOOLEAN DEFAULT true,
    added_by INTEGER REFERENCES users(id),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(group_id, user_id)
);

-- Audit logs table for tracking user actions
CREATE TABLE IF NOT EXISTS audit_logs (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    action VARCHAR(100) NOT NULL,
    resource_type VARCHAR(50) NOT NULL,
    resource_id INTEGER,
    details JSONB,
    ip_address INET,
    user_agent TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Reports table (for storing generated reports)
CREATE TABLE IF NOT EXISTS reports (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    type VARCHAR(100) NOT NULL,
    parameters JSONB,
    data JSONB,
    generated_by INTEGER REFERENCES users(id),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Connector Types table (available connector implementations)
CREATE TABLE IF NOT EXISTS connector_types (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) UNIQUE NOT NULL,
    display_name VARCHAR(255) NOT NULL,
    description TEXT,
    protocol VARCHAR(50) NOT NULL, -- rest, mqtt, modbus, opcua, etc.
    category VARCHAR(50) DEFAULT 'generic', -- generic, industrial, database, file
    config_schema JSONB, -- JSON schema for configuration validation
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Connectors table (configured connector instances)
CREATE TABLE IF NOT EXISTS connectors (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    type_id INTEGER REFERENCES connector_types(id) ON DELETE CASCADE,
    asset_id INTEGER REFERENCES assets(id), -- optional: link to specific asset
    config JSONB NOT NULL, -- connection configuration
    status VARCHAR(20) DEFAULT 'inactive', -- active, inactive, error, connecting
    last_connected TIMESTAMP,
    last_error TEXT,
    enabled BOOLEAN DEFAULT true,
    created_by INTEGER REFERENCES users(id),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Data Mappings table (field transformations for connectors)
CREATE TABLE IF NOT EXISTS data_mappings (
    id SERIAL PRIMARY KEY,
    connector_id INTEGER REFERENCES connectors(id) ON DELETE CASCADE,
    external_field VARCHAR(255) NOT NULL,
    internal_field VARCHAR(255) NOT NULL,
    data_type VARCHAR(50) DEFAULT 'string', -- string, number, boolean, json
    transformation JSONB, -- optional transformation rules
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Connector Logs table (for monitoring connector activity)
CREATE TABLE IF NOT EXISTS connector_logs (
    id SERIAL PRIMARY KEY,
    connector_id INTEGER REFERENCES connectors(id) ON DELETE CASCADE,
    level VARCHAR(20) DEFAULT 'info', -- debug, info, warn, error
    message TEXT NOT NULL,
    data JSONB,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Power Generation Assets table (extends assets for generation-specific data)
CREATE TABLE IF NOT EXISTS generation_assets (
    id SERIAL PRIMARY KEY,
    asset_id INTEGER REFERENCES assets(id) ON DELETE CASCADE,
    generator_type VARCHAR(50) NOT NULL, -- steam, gas, hydro, solar, wind, diesel
    capacity_mw DECIMAL(10,2) NOT NULL, -- rated capacity in MW
    fuel_type VARCHAR(50), -- coal, gas, oil, hydro, solar, wind
    efficiency DECIMAL(5,2), -- efficiency percentage
    min_load_mw DECIMAL(10,2), -- minimum stable load
    max_load_mw DECIMAL(10,2), -- maximum load
    ramp_rate_mw_per_min DECIMAL(10,2), -- ramp rate
    startup_time_minutes INTEGER, -- startup time in minutes
    shutdown_time_minutes INTEGER, -- shutdown time in minutes
    heat_rate_btu_per_kwh DECIMAL(10,2), -- heat rate for thermal units
    emissions_factors JSONB, -- CO2, NOx, SOx emissions per MWh
    grid_connection JSONB, -- interconnection details
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(asset_id)
);

-- Generation Data table (real-time and historical generation data)
CREATE TABLE IF NOT EXISTS generation_data (
    id SERIAL PRIMARY KEY,
    asset_id INTEGER REFERENCES assets(id) ON DELETE CASCADE,
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    power_output_mw DECIMAL(10,2), -- actual power output
    target_output_mw DECIMAL(10,2), -- target/dispatch power
    efficiency DECIMAL(5,2), -- current efficiency
    fuel_consumption DECIMAL(10,2), -- fuel consumption rate
    fuel_consumption_unit VARCHAR(20), -- unit (tons/hour, m3/hour, etc.)
    emissions JSONB, -- current emissions data
    operating_mode VARCHAR(50), -- base_load, peaking, spinning_reserve, etc.
    availability_status VARCHAR(50) DEFAULT 'available', -- available, maintenance, forced_outage, etc.
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Fuel Inventory table
CREATE TABLE IF NOT EXISTS fuel_inventory (
    id SERIAL PRIMARY KEY,
    asset_id INTEGER REFERENCES assets(id) ON DELETE CASCADE,
    fuel_type VARCHAR(50) NOT NULL,
    current_stock DECIMAL(15,2), -- current stock level
    unit VARCHAR(20), -- measurement unit (tons, barrels, m3, etc.)
    minimum_stock DECIMAL(15,2), -- minimum required stock
    maximum_stock DECIMAL(15,2), -- maximum storage capacity
    reorder_point DECIMAL(15,2), -- reorder trigger level
    last_updated TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Fuel Consumption table
CREATE TABLE IF NOT EXISTS fuel_consumption (
    id SERIAL PRIMARY KEY,
    asset_id INTEGER REFERENCES assets(id) ON DELETE CASCADE,
    fuel_type VARCHAR(50) NOT NULL,
    consumption_amount DECIMAL(15,2),
    unit VARCHAR(20),
    consumption_date DATE,
    cost_per_unit DECIMAL(10,2),
    total_cost DECIMAL(15,2),
    supplier VARCHAR(255),
    notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Generation Forecast table
CREATE TABLE IF NOT EXISTS generation_forecast (
    id SERIAL PRIMARY KEY,
    asset_id INTEGER REFERENCES assets(id) ON DELETE CASCADE,
    forecast_date DATE NOT NULL,
    forecast_hour INTEGER NOT NULL, -- 0-23
    predicted_output_mw DECIMAL(10,2),
    confidence_level DECIMAL(5,2), -- confidence percentage
    weather_data JSONB, -- weather conditions for renewable forecasts
    model_used VARCHAR(100), -- forecasting model name
    actual_output_mw DECIMAL(10,2), -- filled in after the fact
    forecast_error_mw DECIMAL(10,2), -- actual - predicted
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(asset_id, forecast_date, forecast_hour)
);

-- Grid Interconnection table
CREATE TABLE IF NOT EXISTS grid_interconnection (
    id SERIAL PRIMARY KEY,
    asset_id INTEGER REFERENCES assets(id) ON DELETE CASCADE,
    interconnection_name VARCHAR(255) NOT NULL,
    transmission_owner VARCHAR(255),
    voltage_kv DECIMAL(8,2),
    capacity_mw DECIMAL(10,2),
    interconnection_agreement JSONB, -- agreement details
    status VARCHAR(50) DEFAULT 'active', -- active, pending, suspended
    last_sync TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Safety Limits table (operational safety thresholds)
CREATE TABLE IF NOT EXISTS safety_limits (
    id SERIAL PRIMARY KEY,
    asset_id INTEGER REFERENCES assets(id) ON DELETE CASCADE,
    parameter VARCHAR(50) NOT NULL, -- voltage, current, temperature, frequency, power
    min_value DECIMAL(10,2),
    max_value DECIMAL(10,2),
    warning_min DECIMAL(10,2),
    warning_max DECIMAL(10,2),
    critical_min DECIMAL(10,2),
    critical_max DECIMAL(10,2),
    unit VARCHAR(20), -- V, A, C, Hz, kW, etc.
    enabled BOOLEAN DEFAULT true,
    auto_shutdown BOOLEAN DEFAULT false, -- trigger emergency shutdown
    description TEXT,
    created_by INTEGER REFERENCES users(id),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(asset_id, parameter)
);

-- Safety Incidents table (recorded safety violations)
CREATE TABLE IF NOT EXISTS safety_incidents (
    id SERIAL PRIMARY KEY,
    asset_id INTEGER REFERENCES assets(id) ON DELETE CASCADE,
    limit_id INTEGER REFERENCES safety_limits(id),
    parameter VARCHAR(50) NOT NULL,
    actual_value DECIMAL(10,2),
    threshold_value DECIMAL(10,2),
    threshold_type VARCHAR(20), -- warning_min, warning_max, critical_min, critical_max
    severity VARCHAR(20) DEFAULT 'warning', -- warning, critical
    status VARCHAR(20) DEFAULT 'active', -- active, acknowledged, resolved
    acknowledged_by INTEGER REFERENCES users(id),
    acknowledged_at TIMESTAMP,
    resolved_by INTEGER REFERENCES users(id),
    resolved_at TIMESTAMP,
    monitoring_data_id INTEGER REFERENCES monitoring_data(id),
    actions_taken TEXT, -- what was done to resolve
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Emergency Procedures table
CREATE TABLE IF NOT EXISTS emergency_procedures (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    trigger_conditions JSONB, -- conditions that trigger this procedure
    automatic_actions JSONB, -- actions to take automatically
    manual_steps JSONB, -- steps for operators to follow
    priority VARCHAR(20) DEFAULT 'medium', -- low, medium, high, critical
    enabled BOOLEAN DEFAULT true,
    created_by INTEGER REFERENCES users(id),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Emergency Contacts table
CREATE TABLE IF NOT EXISTS emergency_contacts (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    role VARCHAR(100),
    phone VARCHAR(20),
    email VARCHAR(255),
    priority INTEGER DEFAULT 1, -- 1 = primary, 2 = secondary, etc.
    available_hours JSONB, -- when this contact is available
    notification_methods JSONB DEFAULT '["email", "sms"]', -- email, sms, call
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Indexes for better performance
CREATE INDEX IF NOT EXISTS idx_assets_type ON assets(type);
CREATE INDEX IF NOT EXISTS idx_assets_status ON assets(status);
CREATE INDEX IF NOT EXISTS idx_monitoring_asset_id ON monitoring_data(asset_id);
CREATE INDEX IF NOT EXISTS idx_monitoring_timestamp ON monitoring_data(timestamp);
CREATE INDEX IF NOT EXISTS idx_alerts_asset_id ON alerts(asset_id);
CREATE INDEX IF NOT EXISTS idx_alerts_status ON alerts(status);
CREATE INDEX IF NOT EXISTS idx_alerts_severity ON alerts(severity);
CREATE INDEX IF NOT EXISTS idx_maintenance_asset_id ON maintenance(asset_id);
CREATE INDEX IF NOT EXISTS idx_maintenance_status ON maintenance(status);
CREATE INDEX IF NOT EXISTS idx_safety_limits_asset_id ON safety_limits(asset_id);
CREATE INDEX IF NOT EXISTS idx_safety_incidents_asset_id ON safety_incidents(asset_id);
CREATE INDEX IF NOT EXISTS idx_safety_incidents_status ON safety_incidents(status);
CREATE INDEX IF NOT EXISTS idx_safety_incidents_severity ON safety_incidents(severity);

-- Insert sample data
INSERT INTO users (email, password, name, role) VALUES
('admin@powerutility.com', '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'System Administrator', 'admin'),
('operator@powerutility.com', '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'Power Operator', 'operator')
ON CONFLICT (email) DO NOTHING;

-- Sample assets
INSERT INTO assets (name, type, location, specifications, created_by) VALUES
('Main Substation A', 'substation', '{"latitude": -36.8485, "longitude": 174.7633, "address": "Auckland CBD"}', '{"capacity": "500MVA", "voltage": "220kV"}', 1),
('Transformer T1', 'transformer', '{"latitude": -36.8485, "longitude": 174.7633}', '{"capacity": "50MVA", "voltage": "220kV/11kV"}', 1),
('Power Line L1', 'line', '{"latitude": -36.8485, "longitude": 174.7633, "length": "10km"}', '{"voltage": "220kV", "type": "overhead"}', 1),
('Steam Turbine ST1', 'generator', '{"latitude": -36.8485, "longitude": 174.7633}', '{"capacity": "200MW", "type": "steam_turbine"}', 1),
('Gas Turbine GT1', 'generator', '{"latitude": -36.8485, "longitude": 174.7633}', '{"capacity": "150MW", "type": "gas_turbine"}', 1),
('Solar Farm SF1', 'generator', '{"latitude": -36.8485, "longitude": 174.7633}', '{"capacity": "50MW", "type": "solar_pv"}', 1),
('Wind Farm WF1', 'generator', '{"latitude": -36.8485, "longitude": 174.7633}', '{"capacity": "100MW", "type": "wind_turbine"}', 1),
('Hydro Plant HP1', 'generator', '{"latitude": -36.8485, "longitude": 174.7633}', '{"capacity": "250MW", "type": "hydro_turbine"}', 1)
ON CONFLICT DO NOTHING;

-- Sample generation assets
INSERT INTO generation_assets (asset_id, generator_type, capacity_mw, fuel_type, efficiency, min_load_mw, max_load_mw, ramp_rate_mw_per_min, startup_time_minutes, heat_rate_btu_per_kwh, emissions_factors) VALUES
(4, 'steam', 200.00, 'coal', 38.50, 80.00, 200.00, 5.00, 480, 8900.00, '{"co2": 950, "nox": 0.15, "sox": 0.80}'),
(5, 'gas', 150.00, 'natural_gas', 45.20, 50.00, 150.00, 15.00, 30, 7200.00, '{"co2": 450, "nox": 0.08, "sox": 0.01}'),
(6, 'solar', 50.00, 'solar', 18.50, 0.00, 50.00, 50.00, 0, 0.00, '{"co2": 0, "nox": 0, "sox": 0}'),
(7, 'wind', 100.00, 'wind', 35.00, 0.00, 100.00, 100.00, 0, 0.00, '{"co2": 0, "nox": 0, "sox": 0}'),
(8, 'hydro', 250.00, 'hydro', 85.00, 50.00, 250.00, 50.00, 15, 0.00, '{"co2": 0, "nox": 0, "sox": 0}')
ON CONFLICT (asset_id) DO NOTHING;

-- Connector Types
INSERT INTO connector_types (name, display_name, description, protocol, category, config_schema) VALUES
('rest-api', 'REST API Connector', 'Connect to REST APIs for data ingestion', 'rest', 'generic',
 '{"type": "object", "properties": {"baseUrl": {"type": "string"}, "endpoints": {"type": "array"}, "auth": {"type": "object"}}, "required": ["baseUrl", "endpoints"]}'),
('mqtt-broker', 'MQTT Broker Connector', 'Connect to MQTT brokers for IoT data', 'mqtt', 'generic',
 '{"type": "object", "properties": {"brokerUrl": {"type": "string"}, "topics": {"type": "array"}, "auth": {"type": "object"}}, "required": ["brokerUrl", "topics"]}'),
('modbus-tcp', 'Modbus TCP Connector', 'Connect to Modbus TCP devices', 'modbus', 'industrial',
 '{"type": "object", "properties": {"host": {"type": "string"}, "port": {"type": "number"}, "registers": {"type": "array"}}, "required": ["host", "registers"]}'),
('opc-ua', 'OPC UA Connector', 'Connect to OPC UA servers', 'opcua', 'industrial',
 '{"type": "object", "properties": {"endpointUrl": {"type": "string"}, "nodes": {"type": "array"}, "auth": {"type": "object"}}, "required": ["endpointUrl", "nodes"]}'),
('database-sql', 'SQL Database Connector', 'Connect to SQL databases', 'database', 'database',
 '{"type": "object", "properties": {"type": {"type": "string"}, "host": {"type": "string"}, "database": {"type": "string"}, "queries": {"type": "array"}}, "required": ["type", "host", "database", "queries"]}')
ON CONFLICT (name) DO NOTHING;

-- Sample safety limits for assets
INSERT INTO safety_limits (asset_id, parameter, min_value, max_value, warning_min, warning_max, critical_min, critical_max, unit, auto_shutdown, description, created_by) VALUES
-- Main Substation A (220kV)
(1, 'voltage', 198.0, 242.0, 209.0, 231.0, 187.0, 253.0, 'kV', true, '220kV bus voltage limits', 1),
(1, 'current', 0, 1318.0, 0, 1186.0, 0, 1450.0, 'A', false, 'Maximum current for 500MVA transformer', 1),
(1, 'temperature', -10.0, 50.0, 0.0, 40.0, -20.0, 60.0, '°C', false, 'Ambient temperature limits', 1),

-- Transformer T1 (220kV/11kV)
(2, 'voltage_primary', 198.0, 242.0, 209.0, 231.0, 187.0, 253.0, 'kV', true, 'Primary voltage limits', 1),
(2, 'voltage_secondary', 9.9, 12.1, 10.45, 11.55, 9.35, 12.65, 'kV', true, 'Secondary voltage limits', 1),
(2, 'current_primary', 0, 131.8, 0, 118.6, 0, 145.0, 'A', false, 'Primary current limits', 1),
(2, 'current_secondary', 0, 2626.0, 0, 2364.0, 0, 2889.0, 'A', false, 'Secondary current limits', 1),
(2, 'temperature', 0, 90.0, 20.0, 80.0, -10.0, 110.0, '°C', true, 'Oil temperature limits', 1),

-- Power Line L1 (220kV)
(3, 'voltage', 198.0, 242.0, 209.0, 231.0, 187.0, 253.0, 'kV', false, 'Line voltage limits', 1),
(3, 'current', 0, 636.0, 0, 572.0, 0, 700.0, 'A', false, 'Line current limits', 1),
(3, 'temperature', -40.0, 80.0, -20.0, 60.0, -50.0, 100.0, '°C', false, 'Conductor temperature limits', 1),

-- Steam Turbine ST1 (200MW)
(4, 'power_output', 0, 200.0, 16.0, 180.0, 0, 220.0, 'MW', false, 'Generator power output limits', 1),
(4, 'frequency', 49.5, 50.5, 49.7, 50.3, 49.0, 51.0, 'Hz', true, 'Grid frequency limits', 1),
(4, 'temperature_steam', 400.0, 600.0, 450.0, 550.0, 350.0, 650.0, '°C', true, 'Steam temperature limits', 1),
(4, 'temperature_oil', 40.0, 80.0, 50.0, 70.0, 30.0, 90.0, '°C', false, 'Oil temperature limits', 1),
(4, 'vibration', 0, 5.0, 0, 3.0, 0, 8.0, 'mm/s', true, 'Vibration limits', 1),

-- Gas Turbine GT1 (150MW)
(5, 'power_output', 0, 150.0, 15.0, 135.0, 0, 165.0, 'MW', false, 'Generator power output limits', 1),
(5, 'frequency', 49.5, 50.5, 49.7, 50.3, 49.0, 51.0, 'Hz', true, 'Grid frequency limits', 1),
(5, 'temperature_exhaust', 400.0, 650.0, 450.0, 600.0, 350.0, 700.0, '°C', true, 'Exhaust temperature limits', 1),
(5, 'temperature_oil', 40.0, 90.0, 50.0, 80.0, 30.0, 100.0, '°C', false, 'Oil temperature limits', 1),
(5, 'pressure_fuel', 50.0, 100.0, 60.0, 90.0, 40.0, 110.0, 'psi', true, 'Fuel pressure limits', 1),

-- Solar Farm SF1 (50MW)
(6, 'power_output', 0, 50.0, 0, 45.0, 0, 55.0, 'MW', false, 'Solar power output limits', 1),
(6, 'voltage_dc', 800.0, 1500.0, 900.0, 1400.0, 700.0, 1600.0, 'V', false, 'DC voltage limits', 1),
(6, 'current_dc', 0, 125.0, 0, 112.5, 0, 137.5, 'A', false, 'DC current limits', 1),
(6, 'temperature_module', -10.0, 85.0, 0.0, 75.0, -20.0, 95.0, '°C', false, 'Module temperature limits', 1),

-- Wind Farm WF1 (100MW)
(7, 'power_output', 0, 100.0, 0, 90.0, 0, 110.0, 'MW', false, 'Wind power output limits', 1),
(7, 'wind_speed', 3.0, 25.0, 4.0, 20.0, 2.0, 30.0, 'm/s', true, 'Wind speed operational limits', 1),
(7, 'rotor_speed', 8.0, 20.0, 10.0, 18.0, 5.0, 25.0, 'rpm', true, 'Rotor speed limits', 1),
(7, 'temperature_gearbox', 40.0, 80.0, 50.0, 70.0, 30.0, 90.0, '°C', true, 'Gearbox temperature limits', 1),

-- Hydro Plant HP1 (250MW)
(8, 'power_output', 0, 250.0, 25.0, 225.0, 0, 275.0, 'MW', false, 'Hydro power output limits', 1),
(8, 'water_flow', 50.0, 500.0, 75.0, 450.0, 25.0, 550.0, 'm³/s', true, 'Water flow limits', 1),
(8, 'water_level', 10.0, 50.0, 15.0, 45.0, 5.0, 55.0, 'm', true, 'Reservoir water level limits', 1),
(8, 'temperature_water', 5.0, 25.0, 8.0, 22.0, 0.0, 30.0, '°C', false, 'Water temperature limits', 1)
ON CONFLICT (asset_id, parameter) DO NOTHING;

-- Sample emergency procedures
INSERT INTO emergency_procedures (name, description, trigger_conditions, automatic_actions, manual_steps, priority, created_by) VALUES
('Overvoltage Protection', 'Automatic response to overvoltage conditions', '{"voltage": {">": 253.0}}', '["disconnect_load", "activate_surge_protectors"]', '["notify_operators", "check_voltage_regulators", "isolate_faulty_equipment"]', 'critical', 1),
('Undervoltage Protection', 'Response to undervoltage conditions', '{"voltage": {"<": 187.0}}', '["activate_voltage_support", "shed_non_critical_load"]', '["notify_grid_operator", "check_transformers", "implement_load_shedding"]', 'critical', 1),
('Overcurrent Protection', 'Protection against excessive current', '{"current": {">": "critical_max"}}', '["trip_breakers", "isolate_sections"]', '["investigate_cause", "check_protection_relays", "restore_power_gradually"]', 'high', 1),
('Overtemperature Protection', 'Equipment overtemperature protection', '{"temperature": {">": "critical_max"}}', '["activate_cooling_systems", "reduce_load"]', '["check_cooling_systems", "monitor_equipment", "schedule_maintenance"]', 'high', 1),
('Generator Protection', 'Comprehensive generator protection', '{"vibration": {">": 8.0}, "frequency": {"<": 49.0, ">": 51.0}}', '["shutdown_generator", "transfer_load"]', '["investigate_vibration_source", "check_frequency_control", "perform_generator_inspection"]', 'critical', 1)
ON CONFLICT DO NOTHING;

-- Sample emergency contacts
INSERT INTO emergency_contacts (name, role, phone, email, priority, available_hours, notification_methods) VALUES
('John Smith', 'Chief Engineer', '+64-21-123-4567', 'john.smith@powerutility.com', 1, '{"start": "06:00", "end": "18:00"}', '["email", "sms", "call"]'),
('Sarah Johnson', 'Operations Manager', '+64-21-234-5678', 'sarah.johnson@powerutility.com', 1, '{"start": "07:00", "end": "19:00"}', '["email", "sms"]'),
('Mike Wilson', 'Maintenance Supervisor', '+64-21-345-6789', 'mike.wilson@powerutility.com', 2, '{"start": "08:00", "end": "17:00"}', '["email", "sms"]'),
('Emergency Control Center', '24/7 Control Room', '+64-9-123-4567', 'control@powerutility.com', 1, '{"start": "00:00", "end": "23:59"}', '["email", "sms", "call"]')
ON CONFLICT DO NOTHING;
