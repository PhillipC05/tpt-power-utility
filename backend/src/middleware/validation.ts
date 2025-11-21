import { Request, Response, NextFunction } from 'express';
import Joi from 'joi';

export const validateRequest = (schema: Joi.ObjectSchema) => {
  return (req: Request, res: Response, next: NextFunction) => {
    const { error } = schema.validate(req.body, { abortEarly: false });

    if (error) {
      const errors = error.details.map(detail => ({
        field: detail.path.join('.'),
        message: detail.message
      }));

      return res.status(400).json({
        message: 'Validation failed',
        errors
      });
    }

    next();
  };
};

// Validation schemas
export const userSchemas = {
  register: Joi.object({
    email: Joi.string().email().required(),
    password: Joi.string()
      .min(8)
      .pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/)
      .required()
      .messages({
        'string.pattern.base': 'Password must contain at least one uppercase letter, one lowercase letter, one number, and one special character'
      }),
    name: Joi.string().min(2).max(100).required(),
    role: Joi.string().valid('admin', 'operator', 'user').default('user')
  }),

  login: Joi.object({
    email: Joi.string().email().required(),
    password: Joi.string().required()
  })
};

export const assetSchemas = {
  create: Joi.object({
    name: Joi.string().min(1).max(255).required(),
    type: Joi.string().min(1).max(100).required(),
    location: Joi.object().optional(),
    status: Joi.string().valid('active', 'maintenance', 'offline', 'decommissioned').default('active'),
    specifications: Joi.object().optional(),
    maintenance_schedule: Joi.object().optional(),
    created_by: Joi.number().integer().positive().required()
  }),

  update: Joi.object({
    name: Joi.string().min(1).max(255).optional(),
    type: Joi.string().min(1).max(100).optional(),
    location: Joi.object().optional(),
    status: Joi.string().valid('active', 'maintenance', 'offline', 'decommissioned').optional(),
    specifications: Joi.object().optional(),
    maintenance_schedule: Joi.object().optional()
  })
};

export const monitoringSchemas = {
  create: Joi.object({
    asset_id: Joi.number().integer().positive().required(),
    voltage: Joi.number().precision(2).optional(),
    current: Joi.number().precision(2).optional(),
    power: Joi.number().precision(2).optional(),
    temperature: Joi.number().precision(2).optional(),
    status: Joi.string().valid('normal', 'warning', 'critical').default('normal'),
    alerts: Joi.array().items(Joi.object()).optional()
  })
};

export const generationSchemas = {
  createAsset: Joi.object({
    assetId: Joi.number().integer().positive().required(),
    generatorType: Joi.string().valid('steam', 'gas', 'hydro', 'solar', 'wind', 'diesel', 'nuclear').required(),
    capacityMw: Joi.number().positive().required(),
    fuelType: Joi.string().optional(),
    efficiency: Joi.number().min(0).max(100).optional(),
    minLoadMw: Joi.number().min(0).optional(),
    maxLoadMw: Joi.number().positive().optional(),
    rampRateMwPerMin: Joi.number().min(0).optional(),
    startupTimeMinutes: Joi.number().integer().min(0).optional(),
    shutdownTimeMinutes: Joi.number().integer().min(0).optional(),
    heatRateBtuPerKwh: Joi.number().positive().optional(),
    emissionsFactors: Joi.object().optional(),
    gridConnection: Joi.object().optional()
  }),

  recordData: Joi.object({
    assetId: Joi.number().integer().positive().required(),
    powerOutputMw: Joi.number().min(0).optional(),
    targetOutputMw: Joi.number().min(0).optional(),
    efficiency: Joi.number().min(0).max(100).optional(),
    fuelConsumption: Joi.number().min(0).optional(),
    fuelConsumptionUnit: Joi.string().optional(),
    emissions: Joi.object().optional(),
    operatingMode: Joi.string().optional(),
    availabilityStatus: Joi.string().default('available')
  }),

  updateFuelInventory: Joi.object({
    assetId: Joi.number().integer().positive().required(),
    fuelType: Joi.string().required(),
    currentStock: Joi.number().min(0).required(),
    unit: Joi.string().required(),
    minimumStock: Joi.number().min(0).optional(),
    maximumStock: Joi.number().positive().optional(),
    reorderPoint: Joi.number().min(0).optional()
  }),

  recordFuelConsumption: Joi.object({
    assetId: Joi.number().integer().positive().required(),
    fuelType: Joi.string().required(),
    amount: Joi.number().positive().required(),
    unit: Joi.string().required(),
    costPerUnit: Joi.number().min(0).optional(),
    supplier: Joi.string().optional(),
    notes: Joi.string().optional()
  }),

  createForecast: Joi.object({
    assetId: Joi.number().integer().positive().required(),
    forecastDate: Joi.date().required(),
    forecastHour: Joi.number().integer().min(0).max(23).required(),
    predictedOutputMw: Joi.number().min(0).optional(),
    confidenceLevel: Joi.number().min(0).max(100).optional(),
    weatherData: Joi.object().optional(),
    modelUsed: Joi.string().optional()
  }),

  updateForecastActuals: Joi.object({
    assetId: Joi.number().integer().positive().required(),
    date: Joi.date().required(),
    hour: Joi.number().integer().min(0).max(23).required(),
    actualOutput: Joi.number().min(0).required()
  }),

  updateAvailability: Joi.object({
    status: Joi.string().valid('available', 'maintenance', 'forced_outage', 'planned_outage').required()
  })
};

export const connectorSchemas = {
  create: Joi.object({
    name: Joi.string().min(1).max(255).required(),
    typeId: Joi.number().integer().positive().required(),
    config: Joi.object().required(),
    assetId: Joi.number().integer().positive().optional()
  }),

  update: Joi.object({
    name: Joi.string().min(1).max(255).optional(),
    config: Joi.object().optional(),
    enabled: Joi.boolean().optional()
  }),

  createMapping: Joi.object({
    externalField: Joi.string().required(),
    internalField: Joi.string().required(),
    dataType: Joi.string().valid('string', 'number', 'boolean', 'json', 'date').default('string'),
    transformation: Joi.object().optional()
  }),

  updateMapping: Joi.object({
    externalField: Joi.string().optional(),
    internalField: Joi.string().optional(),
    dataType: Joi.string().valid('string', 'number', 'boolean', 'json', 'date').optional(),
    transformation: Joi.object().optional()
  })
};
