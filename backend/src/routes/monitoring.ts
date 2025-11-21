import express from 'express';
import pool from '../config/database';
import { validateRequest, monitoringSchemas } from '../middleware/validation';
import { emitMonitoringData, emitAlert } from '../socket';
import { notificationService } from '../services/notificationService';
import { safetyService } from '../services/safetyService';

const router = express.Router();

// Get monitoring data for all assets
router.get('/', async (req, res) => {
  try {
    const monitoringData = await pool.query(`
      SELECT m.*, a.name as asset_name, a.type as asset_type
      FROM monitoring_data m
      JOIN assets a ON m.asset_id = a.id
      ORDER BY m.timestamp DESC
      LIMIT 1000
    `);
    res.json(monitoringData.rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Get monitoring data for specific asset
router.get('/asset/:assetId', async (req, res) => {
  try {
    const { assetId } = req.params;
    const { limit = 100, hours = 24 } = req.query;

    const monitoringData = await pool.query(`
      SELECT * FROM monitoring_data
      WHERE asset_id = $1 AND timestamp >= NOW() - INTERVAL '$2 hours'
      ORDER BY timestamp DESC
      LIMIT $3
    `, [assetId, hours, limit]);

    res.json(monitoringData.rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Add monitoring data
router.post('/', validateRequest(monitoringSchemas.create), async (req, res) => {
  try {
    const {
      asset_id,
      voltage,
      current,
      power,
      temperature,
      status,
      alerts
    } = req.body;

    const newData = await pool.query(`
      INSERT INTO monitoring_data (asset_id, voltage, current, power, temperature, status, alerts)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING *
    `, [asset_id, voltage, current, power, temperature, status || 'normal', alerts]);

    // Check safety limits and create incidents if violations occur
    const safetyIncidents = await safetyService.checkSafetyLimits(newData.rows[0]);

    // Emit real-time monitoring data
    const io = req.app.get('io');
    emitMonitoringData(io, asset_id, newData.rows[0]);

    // Check for alerts
    if (alerts && alerts.length > 0) {
      const createdAlerts = await createAlerts(asset_id, alerts);
      // Emit alerts in real-time
      createdAlerts.forEach((alert: any) => emitAlert(io, alert));
    }

    // Emit safety incidents in real-time
    safetyIncidents.forEach((incident: any) => {
      emitAlert(io, {
        id: incident.id,
        asset_id: incident.asset_id,
        type: 'safety_incident',
        message: `Safety limit violation: ${incident.parameter}`,
        severity: incident.severity,
        created_at: incident.created_at
      });
    });

    res.status(201).json({
      ...newData.rows[0],
      safetyIncidents: safetyIncidents.length
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Get alerts
router.get('/alerts', async (req, res) => {
  try {
    const { status = 'active' } = req.query;
    const alerts = await pool.query(`
      SELECT a.*, asset.name as asset_name
      FROM alerts a
      JOIN assets asset ON a.asset_id = asset.id
      WHERE a.status = $1
      ORDER BY a.created_at DESC
    `, [status]);

    res.json(alerts.rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Update alert status
router.put('/alerts/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { status, resolved_by } = req.body;

    const updatedAlert = await pool.query(`
      UPDATE alerts
      SET status = $1, resolved_by = $2, resolved_at = CURRENT_TIMESTAMP
      WHERE id = $3
      RETURNING *
    `, [status, resolved_by, id]);

    if (updatedAlert.rows.length === 0) {
      return res.status(404).json({ message: 'Alert not found' });
    }

    res.json(updatedAlert.rows[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Get system status summary
router.get('/status/summary', async (req, res) => {
  try {
    const summary = await pool.query(`
      SELECT
        COUNT(*) as total_assets,
        COUNT(CASE WHEN status = 'active' THEN 1 END) as active_assets,
        COUNT(CASE WHEN status = 'maintenance' THEN 1 END) as maintenance_assets,
        COUNT(CASE WHEN status = 'offline' THEN 1 END) as offline_assets,
        COUNT(CASE WHEN alerts.status = 'active' THEN 1 END) as active_alerts
      FROM assets
      LEFT JOIN alerts ON assets.id = alerts.asset_id AND alerts.status = 'active'
    `);

    res.json(summary.rows[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Get safety incidents
router.get('/safety-incidents', async (req, res) => {
  try {
    const incidents = await safetyService.getActiveSafetyIncidents();
    res.json(incidents);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Acknowledge safety incident
router.put('/safety-incidents/:id/acknowledge', async (req, res) => {
  try {
    const { id } = req.params;
    const { userId } = req.body;

    await safetyService.acknowledgeSafetyIncident(parseInt(id), userId);
    res.json({ message: 'Safety incident acknowledged' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Resolve safety incident
router.put('/safety-incidents/:id/resolve', async (req, res) => {
  try {
    const { id } = req.params;
    const { userId, actionsTaken } = req.body;

    await safetyService.resolveSafetyIncident(parseInt(id), userId, actionsTaken);
    res.json({ message: 'Safety incident resolved' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Get safety limits for an asset
router.get('/safety-limits/:assetId', async (req, res) => {
  try {
    const { assetId } = req.params;
    const limits = await safetyService.getSafetyLimits(parseInt(assetId));
    res.json(limits);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Update safety limit
router.put('/safety-limits/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const updates = req.body;

    await safetyService.updateSafetyLimit(parseInt(id), updates);
    res.json({ message: 'Safety limit updated' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Create safety limit
router.post('/safety-limits', async (req, res) => {
  try {
    const limitData = req.body;
    const newLimit = await safetyService.createSafetyLimit(limitData);
    res.status(201).json(newLimit);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Helper function to create alerts
const createAlerts = async (assetId: string, alerts: any[]) => {
  const createdAlerts = [];
  for (const alert of alerts) {
    const result = await pool.query(`
      INSERT INTO alerts (asset_id, type, message, severity)
      VALUES ($1, $2, $3, $4)
      RETURNING *
    `, [assetId, alert.type, alert.message, alert.severity]);
    const alertData = result.rows[0];

    // Get asset information for notifications
    const assetResult = await pool.query('SELECT id, name, type FROM assets WHERE id = $1', [assetId]);
    const asset = assetResult.rows[0];

    // Send notifications asynchronously (don't wait for completion)
    notificationService.sendAlertNotification(alertData, asset).catch(err =>
      console.error('Failed to send alert notification:', err)
    );

    createdAlerts.push(alertData);
  }
  return createdAlerts;
};

export default router;
