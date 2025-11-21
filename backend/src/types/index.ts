// Centralized TypeScript types for the Power Utility Management System

// User types
export interface User {
  id: number;
  email: string;
  name: string;
  role: string;
  created_at?: string;
  updated_at?: string;
}

export interface LoginData {
  email: string;
  password: string;
}

export interface RegisterData {
  email: string;
  password: string;
  name: string;
  role?: string;
}

export interface AuthResponse {
  token: string;
  user: User;
}

// Asset types
export interface Asset {
  id: number;
  name: string;
  type: string;
  location: {
    latitude: number;
    longitude: number;
    address?: string;
  };
  status: string;
  specifications?: any;
  maintenance_schedule?: any;
  created_by?: number;
  created_by_name?: string;
  created_at: string;
  updated_at?: string;
}

export interface AssetFormData {
  name: string;
  type: string;
  status: string;
  location: {
    latitude: string;
    longitude: string;
    address: string;
  };
  specifications: string;
}

// Monitoring types
export interface MonitoringData {
  id: number;
  asset_id: number;
  asset_name?: string;
  voltage?: number;
  current?: number;
  power?: number;
  temperature?: number;
  status: string;
  alerts?: any[];
  timestamp: string;
}

export interface SystemStats {
  totalAssets: number;
  activeAssets: number;
  monitoringAssets: number;
  offlineAssets: number;
  activeAlerts: number;
  totalReadings: number;
}

// Alert types
export interface AlertData {
  id: number;
  asset_id: number;
  asset_name?: string;
  type: string;
  message: string;
  severity: string;
  status: string;
  resolved_by?: number;
  resolved_at?: string;
  created_at: string;
}

// Maintenance types
export interface Maintenance {
  id: number;
  asset_id: number;
  scheduled_date: string;
  completed_date?: string;
  description?: string;
  status: string;
  priority: string;
  assigned_to?: number;
  notes?: string;
  created_at: string;
  updated_at?: string;
}

// Audit types
export interface AuditLog {
  id: number;
  user_id: number;
  action: string;
  resource_type: string;
  resource_id?: number;
  details?: any;
  ip_address?: string;
  user_agent?: string;
  created_at: string;
}

// Report types
export interface Report {
  id: number;
  name: string;
  type: string;
  parameters?: any;
  data?: any;
  generated_by: number;
  created_at: string;
}

// Connector types
export interface ConnectorType {
  id: number;
  name: string;
  display_name: string;
  description?: string;
  protocol: string;
  category: string;
  config_schema?: any;
  created_at: string;
}

export interface Connector {
  id: number;
  name: string;
  type_id: number;
  asset_id?: number;
  config: any;
  status: string;
  last_connected?: string;
  last_error?: string;
  enabled: boolean;
  created_by: number;
  created_at: string;
  updated_at?: string;
}

// Data mapping types
export interface MappingRule {
  id: number;
  connectorId: number;
  externalField: string;
  internalField: string;
  dataType: 'string' | 'number' | 'boolean' | 'json' | 'date';
  transformation?: {
    scale?: number;
    offset?: number;
    unit?: string;
    formula?: string;
    defaultValue?: any;
  };
}

// Generation types
export interface GenerationAsset {
  id: number;
  assetId: number;
  generatorType: string;
  capacityMw: number;
  fuelType?: string;
  efficiency?: number;
  minLoadMw?: number;
  maxLoadMw?: number;
  rampRateMwPerMin?: number;
  startupTimeMinutes?: number;
  shutdownTimeMinutes?: number;
  heatRateBtuPerKwh?: number;
  emissionsFactors?: Record<string, number>;
  gridConnection?: any;
}

export interface GenerationData {
  id: number;
  assetId: number;
  timestamp: Date;
  powerOutputMw?: number;
  targetOutputMw?: number;
  efficiency?: number;
  fuelConsumption?: number;
  fuelConsumptionUnit?: string;
  emissions?: Record<string, number>;
  operatingMode?: string;
  availabilityStatus: string;
}

export interface FuelInventory {
  id: number;
  assetId: number;
  fuelType: string;
  currentStock: number;
  unit: string;
  minimumStock?: number;
  maximumStock?: number;
  reorderPoint?: number;
  lastUpdated: Date;
}

export interface GenerationForecast {
  id: number;
  assetId: number;
  forecastDate: Date;
  forecastHour: number;
  predictedOutputMw?: number;
  confidenceLevel?: number;
  weatherData?: any;
  modelUsed?: string;
  actualOutputMw?: number;
  forecastErrorMw?: number;
}

// API Response types
export interface ApiResponse<T> {
  data: T;
  message?: string;
  error?: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

// Form types
export interface CreateAssetRequest {
  name: string;
  type: string;
  location: any;
  status?: string;
  specifications?: any;
  maintenance_schedule?: any;
  created_by: number;
}

export interface UpdateAssetRequest {
  name?: string;
  type?: string;
  location?: any;
  status?: string;
  specifications?: any;
  maintenance_schedule?: any;
}

export interface CreateAlertRequest {
  asset_id: number;
  type: string;
  message: string;
  severity?: string;
}

export interface UpdateAlertRequest {
  status: string;
  resolved_by?: number;
}

// Socket event types
export interface MonitoringDataUpdate {
  assetId: number;
  data: MonitoringData;
}

export interface AlertCreated {
  alert: AlertData;
}

export interface ConnectionStatusUpdate {
  connectorId: number;
  status: string;
  lastError?: string;
}
