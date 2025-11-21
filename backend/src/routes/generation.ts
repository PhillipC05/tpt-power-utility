import express from 'express';
import { generationService } from '../services/GenerationService';
import { validateRequest, generationSchemas } from '../middleware/validation';

const router = express.Router();

// Get all generation assets
router.get('/assets', async (req, res) => {
  try {
    const assets = await generationService.getGenerationAssets();
    res.json(assets);
  } catch (error) {
    console.error('Error fetching generation assets:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Get generation asset by asset ID
router.get('/assets/:assetId', async (req, res) => {
  try {
    const assetId = parseInt(req.params.assetId);
    const asset = await generationService.getGenerationAsset(assetId);

    if (!asset) {
      return res.status(404).json({ message: 'Generation asset not found' });
    }

    res.json(asset);
  } catch (error) {
    console.error('Error fetching generation asset:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Create generation asset
router.post('/assets', validateRequest(generationSchemas.createAsset), async (req, res) => {
  try {
    const assetData = req.body;
    const assetId = await generationService.createGenerationAsset(assetData);
    res.status(201).json({ id: assetId, message: 'Generation asset created successfully' });
  } catch (error) {
    console.error('Error creating generation asset:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Record generation data
router.post('/data', validateRequest(generationSchemas.recordData), async (req, res) => {
  try {
    const data = req.body;
    const recordId = await generationService.recordGenerationData(data);
    res.status(201).json({ id: recordId, message: 'Generation data recorded successfully' });
  } catch (error) {
    console.error('Error recording generation data:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Get generation data for asset
router.get('/data/:assetId', async (req, res) => {
  try {
    const assetId = parseInt(req.params.assetId);
    const hours = parseInt(req.query.hours as string) || 24;
    const data = await generationService.getGenerationData(assetId, hours);
    res.json(data);
  } catch (error) {
    console.error('Error fetching generation data:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Get latest generation data for asset
router.get('/data/:assetId/latest', async (req, res) => {
  try {
    const assetId = parseInt(req.params.assetId);
    const data = await generationService.getLatestGenerationData(assetId);
    res.json(data);
  } catch (error) {
    console.error('Error fetching latest generation data:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Fuel Inventory Management
router.get('/fuel/:assetId', async (req, res) => {
  try {
    const assetId = parseInt(req.params.assetId);
    const inventory = await generationService.getFuelInventory(assetId);
    res.json(inventory);
  } catch (error) {
    console.error('Error fetching fuel inventory:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

router.post('/fuel', validateRequest(generationSchemas.updateFuelInventory), async (req, res) => {
  try {
    const inventory = req.body;
    await generationService.updateFuelInventory(inventory);
    res.json({ message: 'Fuel inventory updated successfully' });
  } catch (error) {
    console.error('Error updating fuel inventory:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

router.post('/fuel/consumption', validateRequest(generationSchemas.recordFuelConsumption), async (req, res) => {
  try {
    const { assetId, fuelType, amount, unit, costPerUnit, supplier, notes } = req.body;
    const recordId = await generationService.recordFuelConsumption(
      assetId, fuelType, amount, unit, costPerUnit, supplier, notes
    );
    res.status(201).json({ id: recordId, message: 'Fuel consumption recorded successfully' });
  } catch (error) {
    console.error('Error recording fuel consumption:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Generation Forecasting
router.post('/forecast', validateRequest(generationSchemas.createForecast), async (req, res) => {
  try {
    const forecast = req.body;
    const forecastId = await generationService.createForecast(forecast);
    res.status(201).json({ id: forecastId, message: 'Forecast created successfully' });
  } catch (error) {
    console.error('Error creating forecast:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

router.get('/forecast/:assetId', async (req, res) => {
  try {
    const assetId = parseInt(req.params.assetId);
    const startDate = new Date(req.query.startDate as string);
    const endDate = new Date(req.query.endDate as string);

    if (!startDate || !endDate) {
      return res.status(400).json({ message: 'startDate and endDate are required' });
    }

    const forecasts = await generationService.getForecasts(assetId, startDate, endDate);
    res.json(forecasts);
  } catch (error) {
    console.error('Error fetching forecasts:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

router.put('/forecast/actuals', validateRequest(generationSchemas.updateForecastActuals), async (req, res) => {
  try {
    const { assetId, date, hour, actualOutput } = req.body;
    await generationService.updateForecastActuals(assetId, new Date(date), hour, actualOutput);
    res.json({ message: 'Forecast actuals updated successfully' });
  } catch (error) {
    console.error('Error updating forecast actuals:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Analytics and Reporting
router.get('/analytics/total-generation', async (req, res) => {
  try {
    const hours = parseInt(req.query.hours as string) || 24;
    const totals = await generationService.getTotalGeneration(hours);
    res.json(totals);
  } catch (error) {
    console.error('Error fetching total generation:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

router.get('/analytics/efficiency/:assetId', async (req, res) => {
  try {
    const assetId = parseInt(req.params.assetId);
    const days = parseInt(req.query.days as string) || 30;
    const metrics = await generationService.getEfficiencyMetrics(assetId, days);
    res.json(metrics);
  } catch (error) {
    console.error('Error fetching efficiency metrics:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

router.get('/analytics/fuel-consumption/:assetId', async (req, res) => {
  try {
    const assetId = parseInt(req.params.assetId);
    const startDate = new Date(req.query.startDate as string);
    const endDate = new Date(req.query.endDate as string);

    if (!startDate || !endDate) {
      return res.status(400).json({ message: 'startDate and endDate are required' });
    }

    const report = await generationService.getFuelConsumptionReport(assetId, startDate, endDate);
    res.json(report);
  } catch (error) {
    console.error('Error fetching fuel consumption report:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

router.get('/analytics/forecast-accuracy/:assetId', async (req, res) => {
  try {
    const assetId = parseInt(req.params.assetId);
    const days = parseInt(req.query.days as string) || 30;
    const accuracy = await generationService.getForecastAccuracy(assetId, days);
    res.json(accuracy);
  } catch (error) {
    console.error('Error fetching forecast accuracy:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

router.get('/analytics/emissions/:assetId', async (req, res) => {
  try {
    const assetId = parseInt(req.params.assetId);
    const startDate = new Date(req.query.startDate as string);
    const endDate = new Date(req.query.endDate as string);

    if (!startDate || !endDate) {
      return res.status(400).json({ message: 'startDate and endDate are required' });
    }

    const emissions = await generationService.getEmissionsReport(assetId, startDate, endDate);
    res.json(emissions);
  } catch (error) {
    console.error('Error fetching emissions report:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Grid Operations
router.get('/grid/available-capacity', async (req, res) => {
  try {
    const capacity = await generationService.getAvailableCapacity();
    res.json(capacity);
  } catch (error) {
    console.error('Error fetching available capacity:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

router.put('/availability/:assetId', validateRequest(generationSchemas.updateAvailability), async (req, res) => {
  try {
    const assetId = parseInt(req.params.assetId);
    const { status } = req.body;
    await generationService.updateAvailabilityStatus(assetId, status);
    res.json({ message: 'Availability status updated successfully' });
  } catch (error) {
    console.error('Error updating availability status:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

export default router;
