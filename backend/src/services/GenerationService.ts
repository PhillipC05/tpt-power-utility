import pool from '../config/database';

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

export class GenerationService {
  // Generation Assets
  async getGenerationAssets(): Promise<GenerationAsset[]> {
    const result = await pool.query(`
      SELECT ga.*, a.name as asset_name, a.status as asset_status
      FROM generation_assets ga
      JOIN assets a ON ga.asset_id = a.id
      ORDER BY a.name
    `);
    return result.rows;
  }

  async getGenerationAsset(assetId: number): Promise<GenerationAsset | null> {
    const result = await pool.query(
      'SELECT * FROM generation_assets WHERE asset_id = $1',
      [assetId]
    );
    return result.rows[0] || null;
  }

  async createGenerationAsset(asset: Omit<GenerationAsset, 'id'>): Promise<number> {
    const result = await pool.query(
      `INSERT INTO generation_assets (
        asset_id, generator_type, capacity_mw, fuel_type, efficiency,
        min_load_mw, max_load_mw, ramp_rate_mw_per_min, startup_time_minutes,
        shutdown_time_minutes, heat_rate_btu_per_kwh, emissions_factors, grid_connection
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
      RETURNING id`,
      [
        asset.assetId,
        asset.generatorType,
        asset.capacityMw,
        asset.fuelType,
        asset.efficiency,
        asset.minLoadMw,
        asset.maxLoadMw,
        asset.rampRateMwPerMin,
        asset.startupTimeMinutes,
        asset.shutdownTimeMinutes,
        asset.heatRateBtuPerKwh,
        asset.emissionsFactors,
        asset.gridConnection
      ]
    );
    return result.rows[0].id;
  }

  // Generation Data
  async recordGenerationData(data: Omit<GenerationData, 'id'>): Promise<number> {
    const result = await pool.query(
      `INSERT INTO generation_data (
        asset_id, power_output_mw, target_output_mw, efficiency,
        fuel_consumption, fuel_consumption_unit, emissions,
        operating_mode, availability_status
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      RETURNING id`,
      [
        data.assetId,
        data.powerOutputMw,
        data.targetOutputMw,
        data.efficiency,
        data.fuelConsumption,
        data.fuelConsumptionUnit,
        data.emissions,
        data.operatingMode,
        data.availabilityStatus
      ]
    );
    return result.rows[0].id;
  }

  async getGenerationData(assetId: number, hours: number = 24): Promise<GenerationData[]> {
    const result = await pool.query(
      `SELECT * FROM generation_data
       WHERE asset_id = $1 AND timestamp >= NOW() - INTERVAL '$2 hours'
       ORDER BY timestamp DESC`,
      [assetId, hours]
    );
    return result.rows;
  }

  async getLatestGenerationData(assetId: number): Promise<GenerationData | null> {
    const result = await pool.query(
      'SELECT * FROM generation_data WHERE asset_id = $1 ORDER BY timestamp DESC LIMIT 1',
      [assetId]
    );
    return result.rows[0] || null;
  }

  // Fuel Management
  async getFuelInventory(assetId: number): Promise<FuelInventory[]> {
    const result = await pool.query(
      'SELECT * FROM fuel_inventory WHERE asset_id = $1 ORDER BY fuel_type',
      [assetId]
    );
    return result.rows;
  }

  async updateFuelInventory(inventory: Omit<FuelInventory, 'id' | 'lastUpdated'>): Promise<void> {
    await pool.query(
      `INSERT INTO fuel_inventory (
        asset_id, fuel_type, current_stock, unit, minimum_stock,
        maximum_stock, reorder_point, last_updated
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, CURRENT_TIMESTAMP)
      ON CONFLICT (asset_id, fuel_type) DO UPDATE SET
        current_stock = EXCLUDED.current_stock,
        minimum_stock = EXCLUDED.minimum_stock,
        maximum_stock = EXCLUDED.maximum_stock,
        reorder_point = EXCLUDED.reorder_point,
        last_updated = CURRENT_TIMESTAMP`,
      [
        inventory.assetId,
        inventory.fuelType,
        inventory.currentStock,
        inventory.unit,
        inventory.minimumStock,
        inventory.maximumStock,
        inventory.reorderPoint
      ]
    );
  }

  async recordFuelConsumption(
    assetId: number,
    fuelType: string,
    amount: number,
    unit: string,
    costPerUnit?: number,
    supplier?: string,
    notes?: string
  ): Promise<number> {
    const totalCost = costPerUnit ? amount * costPerUnit : null;

    const result = await pool.query(
      `INSERT INTO fuel_consumption (
        asset_id, fuel_type, consumption_amount, unit, consumption_date,
        cost_per_unit, total_cost, supplier, notes
      ) VALUES ($1, $2, $3, $4, CURRENT_DATE, $5, $6, $7, $8)
      RETURNING id`,
      [assetId, fuelType, amount, unit, costPerUnit, totalCost, supplier, notes]
    );

    // Update fuel inventory
    await pool.query(
      'UPDATE fuel_inventory SET current_stock = current_stock - $1, last_updated = CURRENT_TIMESTAMP WHERE asset_id = $2 AND fuel_type = $3',
      [amount, assetId, fuelType]
    );

    return result.rows[0].id;
  }

  // Generation Forecasting
  async createForecast(forecast: Omit<GenerationForecast, 'id'>): Promise<number> {
    const result = await pool.query(
      `INSERT INTO generation_forecast (
        asset_id, forecast_date, forecast_hour, predicted_output_mw,
        confidence_level, weather_data, model_used
      ) VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING id`,
      [
        forecast.assetId,
        forecast.forecastDate,
        forecast.forecastHour,
        forecast.predictedOutputMw,
        forecast.confidenceLevel,
        forecast.weatherData,
        forecast.modelUsed
      ]
    );
    return result.rows[0].id;
  }

  async getForecasts(assetId: number, startDate: Date, endDate: Date): Promise<GenerationForecast[]> {
    const result = await pool.query(
      `SELECT * FROM generation_forecast
       WHERE asset_id = $1 AND forecast_date BETWEEN $2 AND $3
       ORDER BY forecast_date, forecast_hour`,
      [assetId, startDate, endDate]
    );
    return result.rows;
  }

  async updateForecastActuals(assetId: number, date: Date, hour: number, actualOutput: number): Promise<void> {
    await pool.query(
      `UPDATE generation_forecast
       SET actual_output_mw = $1, forecast_error_mw = $1 - predicted_output_mw
       WHERE asset_id = $2 AND forecast_date = $3 AND forecast_hour = $4`,
      [actualOutput, assetId, date, hour]
    );
  }

  // Analytics and Reporting
  async getTotalGeneration(hours: number = 24): Promise<{ assetId: number; totalMw: number; assetName: string }[]> {
    const result = await pool.query(
      `SELECT
        gd.asset_id,
        SUM(gd.power_output_mw) as total_mw,
        a.name as asset_name
       FROM generation_data gd
       JOIN assets a ON gd.asset_id = a.id
       WHERE gd.timestamp >= NOW() - INTERVAL '$1 hours'
       GROUP BY gd.asset_id, a.name
       ORDER BY total_mw DESC`,
      [hours]
    );
    return result.rows;
  }

  async getEfficiencyMetrics(assetId: number, days: number = 30): Promise<any[]> {
    const result = await pool.query(
      `SELECT
        DATE(timestamp) as date,
        AVG(efficiency) as avg_efficiency,
        MIN(efficiency) as min_efficiency,
        MAX(efficiency) as max_efficiency,
        AVG(power_output_mw) as avg_output
       FROM generation_data
       WHERE asset_id = $1 AND timestamp >= NOW() - INTERVAL '$2 days'
       GROUP BY DATE(timestamp)
       ORDER BY date`,
      [assetId, days]
    );
    return result.rows;
  }

  async getFuelConsumptionReport(assetId: number, startDate: Date, endDate: Date): Promise<any[]> {
    const result = await pool.query(
      `SELECT
        fuel_type,
        SUM(consumption_amount) as total_consumption,
        unit,
        AVG(cost_per_unit) as avg_cost_per_unit,
        SUM(total_cost) as total_cost
       FROM fuel_consumption
       WHERE asset_id = $1 AND consumption_date BETWEEN $2 AND $3
       GROUP BY fuel_type, unit
       ORDER BY fuel_type`,
      [assetId, startDate, endDate]
    );
    return result.rows;
  }

  async getForecastAccuracy(assetId: number, days: number = 30): Promise<any> {
    const result = await pool.query(
      `SELECT
        COUNT(*) as total_forecasts,
        AVG(ABS(forecast_error_mw)) as avg_error_mw,
        AVG(confidence_level) as avg_confidence,
        AVG(CASE WHEN ABS(forecast_error_mw / NULLIF(predicted_output_mw, 0)) <= 0.1 THEN 1 ELSE 0 END) * 100 as accuracy_percentage
       FROM generation_forecast
       WHERE asset_id = $1
         AND forecast_date >= CURRENT_DATE - INTERVAL '$2 days'
         AND actual_output_mw IS NOT NULL`,
      [assetId, days]
    );
    return result.rows[0];
  }

  // Emissions Tracking
  async getEmissionsReport(assetId: number, startDate: Date, endDate: Date): Promise<any[]> {
    const result = await pool.query(
      `SELECT
        DATE(gd.timestamp) as date,
        SUM((gd.emissions->>'co2')::numeric * gd.power_output_mw) as co2_emissions,
        SUM((gd.emissions->>'nox')::numeric * gd.power_output_mw) as nox_emissions,
        SUM((gd.emissions->>'sox')::numeric * gd.power_output_mw) as sox_emissions,
        SUM(gd.power_output_mw) as total_generation_mw
       FROM generation_data gd
       WHERE gd.asset_id = $1
         AND gd.timestamp BETWEEN $2 AND $3
         AND gd.emissions IS NOT NULL
       GROUP BY DATE(gd.timestamp)
       ORDER BY date`,
      [assetId, startDate, endDate]
    );
    return result.rows;
  }

  // Grid Operations
  async getAvailableCapacity(): Promise<{ assetId: number; availableMw: number; assetName: string }[]> {
    const result = await pool.query(
      `SELECT
        ga.asset_id,
        ga.capacity_mw - COALESCE(gd.power_output_mw, 0) as available_mw,
        a.name as asset_name
       FROM generation_assets ga
       JOIN assets a ON ga.asset_id = a.id
       LEFT JOIN generation_data gd ON ga.asset_id = gd.asset_id
         AND gd.timestamp = (SELECT MAX(timestamp) FROM generation_data WHERE asset_id = ga.asset_id)
       WHERE a.status = 'active'
         AND COALESCE(gd.availability_status, 'available') = 'available'
       ORDER BY available_mw DESC`,
    );
    return result.rows;
  }

  async updateAvailabilityStatus(assetId: number, status: string): Promise<void> {
    await pool.query(
      `INSERT INTO generation_data (asset_id, availability_status)
       VALUES ($1, $2)`,
      [assetId, status]
    );
  }
}

export const generationService = new GenerationService();
