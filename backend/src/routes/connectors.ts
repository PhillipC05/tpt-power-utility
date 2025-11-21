import express from 'express';
import pool from '../config/database';
import { connectionManager } from '../services/ConnectionManager';
import { validateRequest, connectorSchemas } from '../middleware/validation';

const router = express.Router();

// Get all connector types
router.get('/connector-types', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM connector_types ORDER BY name');
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching connector types:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Get all connectors
router.get('/', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        c.*,
        ct.name as type_name,
        ct.display_name,
        ct.protocol,
        ct.category
      FROM connectors c
      JOIN connector_types ct ON c.type_id = ct.id
      ORDER BY c.name
    `);
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching connectors:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Get connector by ID
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query(`
      SELECT
        c.*,
        ct.name as type_name,
        ct.display_name,
        ct.protocol,
        ct.category,
        ct.config_schema
      FROM connectors c
      JOIN connector_types ct ON c.type_id = ct.id
      WHERE c.id = $1
    `, [id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Connector not found' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error fetching connector:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Create new connector
router.post('/', validateRequest(connectorSchemas.create), async (req, res) => {
  try {
    const { name, typeId, config, assetId } = req.body;
    const createdBy = (req as any).user?.id;

    const connectorId = await connectionManager.createConnector(
      name,
      typeId,
      config,
      assetId,
      createdBy
    );

    res.status(201).json({
      id: connectorId,
      message: 'Connector created successfully'
    });
  } catch (error) {
    console.error('Error creating connector:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Update connector
router.put('/:id', validateRequest(connectorSchemas.update), async (req, res) => {
  try {
    const { id } = req.params;
    const { name, config, enabled } = req.body;

    await pool.query(
      `UPDATE connectors
       SET name = $1, config = $2, enabled = $3, updated_at = CURRENT_TIMESTAMP
       WHERE id = $4`,
      [name, config, enabled, id]
    );

    // Restart connector if it's running and config changed
    const connector = connectionManager.getConnector(parseInt(id));
    if (connector && connector.isEnabled()) {
      await connectionManager.restartConnector(parseInt(id));
    }

    res.json({ message: 'Connector updated successfully' });
  } catch (error) {
    console.error('Error updating connector:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Delete connector
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    await connectionManager.deleteConnector(parseInt(id));
    res.json({ message: 'Connector deleted successfully' });
  } catch (error) {
    console.error('Error deleting connector:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Start connector
router.post('/:id/start', async (req, res) => {
  try {
    const { id } = req.params;
    await connectionManager.startConnector(parseInt(id));
    res.json({ message: 'Connector started successfully' });
  } catch (error) {
    console.error('Error starting connector:', error);
    res.status(500).json({ message: error instanceof Error ? error.message : 'Server error' });
  }
});

// Stop connector
router.post('/:id/stop', async (req, res) => {
  try {
    const { id } = req.params;
    await connectionManager.stopConnector(parseInt(id));
    res.json({ message: 'Connector stopped successfully' });
  } catch (error) {
    console.error('Error stopping connector:', error);
    res.status(500).json({ message: error instanceof Error ? error.message : 'Server error' });
  }
});

// Restart connector
router.post('/:id/restart', async (req, res) => {
  try {
    const { id } = req.params;
    await connectionManager.restartConnector(parseInt(id));
    res.json({ message: 'Connector restarted successfully' });
  } catch (error) {
    console.error('Error restarting connector:', error);
    res.status(500).json({ message: error instanceof Error ? error.message : 'Server error' });
  }
});

// Get connector logs
router.get('/:id/logs', async (req, res) => {
  try {
    const { id } = req.params;
    const limit = parseInt(req.query.limit as string) || 100;

    const result = await pool.query(
      'SELECT * FROM connector_logs WHERE connector_id = $1 ORDER BY created_at DESC LIMIT $2',
      [id, limit]
    );

    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching connector logs:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Get data mappings for connector
router.get('/:id/mappings', async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query(
      'SELECT * FROM data_mappings WHERE connector_id = $1 ORDER BY external_field',
      [id]
    );
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching data mappings:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Create data mapping
router.post('/:id/mappings', validateRequest(connectorSchemas.createMapping), async (req, res) => {
  try {
    const { id } = req.params;
    const { externalField, internalField, dataType, transformation } = req.body;

    const result = await pool.query(
      `INSERT INTO data_mappings (connector_id, external_field, internal_field, data_type, transformation)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id`,
      [id, externalField, internalField, dataType, transformation]
    );

    res.status(201).json({
      id: result.rows[0].id,
      message: 'Data mapping created successfully'
    });
  } catch (error) {
    console.error('Error creating data mapping:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Update data mapping
router.put('/:connectorId/mappings/:mappingId', validateRequest(connectorSchemas.updateMapping), async (req, res) => {
  try {
    const { mappingId } = req.params;
    const { externalField, internalField, dataType, transformation } = req.body;

    await pool.query(
      `UPDATE data_mappings
       SET external_field = $1, internal_field = $2, data_type = $3, transformation = $4
       WHERE id = $5`,
      [externalField, internalField, dataType, transformation, mappingId]
    );

    res.json({ message: 'Data mapping updated successfully' });
  } catch (error) {
    console.error('Error updating data mapping:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Delete data mapping
router.delete('/:connectorId/mappings/:mappingId', async (req, res) => {
  try {
    const { mappingId } = req.params;
    await pool.query('DELETE FROM data_mappings WHERE id = $1', [mappingId]);
    res.json({ message: 'Data mapping deleted successfully' });
  } catch (error) {
    console.error('Error deleting data mapping:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Get connector statistics
router.get('/:id/stats', async (req, res) => {
  try {
    const { id } = req.params;

    // Get log statistics
    const logStats = await pool.query(
      `SELECT
        COUNT(*) as total_logs,
        COUNT(CASE WHEN level = 'error' THEN 1 END) as error_logs,
        COUNT(CASE WHEN level = 'warn' THEN 1 END) as warn_logs,
        MAX(created_at) as last_log_time
       FROM connector_logs WHERE connector_id = $1`,
      [id]
    );

    // Get data processing statistics
    const dataStats = await pool.query(
      `SELECT COUNT(*) as total_records FROM monitoring_data WHERE asset_id IN (
        SELECT asset_id FROM connectors WHERE id = $1 AND asset_id IS NOT NULL
      )`,
      [id]
    );

    res.json({
      logs: logStats.rows[0],
      data: dataStats.rows[0]
    });
  } catch (error) {
    console.error('Error fetching connector statistics:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

export default router;
