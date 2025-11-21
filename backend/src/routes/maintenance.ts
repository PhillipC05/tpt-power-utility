import express from 'express';
import pool from '../config/database';
import { validateRequest } from '../middleware/validation';
import { notificationService } from '../services/notificationService';

const router = express.Router();

// Validation schemas
const maintenanceSchemas = {
  create: {
    asset_id: 'number',
    scheduled_date: 'string',
    description: 'string',
    priority: 'string',
    assigned_to: 'number'
  },
  update: {
    scheduled_date: 'string',
    completed_date: 'string',
    description: 'string',
    status: 'string',
    priority: 'string',
    assigned_to: 'number',
    notes: 'string'
  }
};

// Get all maintenance records
router.get('/', async (req, res) => {
  try {
    const { status, priority, asset_id, upcoming } = req.query;

    let query = `
      SELECT m.*,
             a.name as asset_name,
             a.type as asset_type,
             u.name as assigned_to_name
      FROM maintenance m
      JOIN assets a ON m.asset_id = a.id
      LEFT JOIN users u ON m.assigned_to = u.id
    `;

    const conditions = [];
    const params = [];

    if (status) {
      conditions.push(`m.status = $${params.length + 1}`);
      params.push(status);
    }

    if (priority) {
      conditions.push(`m.priority = $${params.length + 1}`);
      params.push(priority);
    }

    if (asset_id) {
      conditions.push(`m.asset_id = $${params.length + 1}`);
      params.push(asset_id);
    }

    if (upcoming === 'true') {
      conditions.push(`m.scheduled_date >= CURRENT_DATE AND m.status = 'scheduled'`);
    }

    if (conditions.length > 0) {
      query += ' WHERE ' + conditions.join(' AND ');
    }

    query += ' ORDER BY m.scheduled_date ASC';

    const result = await pool.query(query, params);
    res.json(result.rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Get maintenance by ID
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query(`
      SELECT m.*,
             a.name as asset_name,
             a.type as asset_type,
             u.name as assigned_to_name
      FROM maintenance m
      JOIN assets a ON m.asset_id = a.id
      LEFT JOIN users u ON m.assigned_to = u.id
      WHERE m.id = $1
    `, [id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Maintenance record not found' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Create maintenance record
router.post('/', async (req, res) => {
  try {
    const {
      asset_id,
      scheduled_date,
      description,
      priority = 'medium',
      assigned_to
    } = req.body;

    const result = await pool.query(`
      INSERT INTO maintenance (asset_id, scheduled_date, description, priority, assigned_to)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING *
    `, [asset_id, scheduled_date, description, priority, assigned_to]);

    // Get asset details for notifications
    const assetResult = await pool.query('SELECT id, name, type FROM assets WHERE id = $1', [asset_id]);
    const asset = assetResult.rows[0];

    // Send maintenance reminder notification
    notificationService.sendMaintenanceReminder(
      asset,
      new Date(scheduled_date),
      description
    ).catch(err => console.error('Failed to send maintenance notification:', err));

    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Update maintenance record
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const {
      scheduled_date,
      completed_date,
      description,
      status,
      priority,
      assigned_to,
      notes
    } = req.body;

    const result = await pool.query(`
      UPDATE maintenance
      SET scheduled_date = $1,
          completed_date = $2,
          description = $3,
          status = $4,
          priority = $5,
          assigned_to = $6,
          notes = $7,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = $8
      RETURNING *
    `, [scheduled_date, completed_date, description, status, priority, assigned_to, notes, id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Maintenance record not found' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Delete maintenance record
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query('DELETE FROM maintenance WHERE id = $1 RETURNING *', [id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Maintenance record not found' });
    }

    res.json({ message: 'Maintenance record deleted successfully' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Get maintenance statistics
router.get('/stats/overview', async (req, res) => {
  try {
    const stats = await pool.query(`
      SELECT
        COUNT(*) as total_maintenance,
        COUNT(CASE WHEN status = 'scheduled' THEN 1 END) as scheduled,
        COUNT(CASE WHEN status = 'in_progress' THEN 1 END) as in_progress,
        COUNT(CASE WHEN status = 'completed' THEN 1 END) as completed,
        COUNT(CASE WHEN status = 'cancelled' THEN 1 END) as cancelled,
        COUNT(CASE WHEN scheduled_date >= CURRENT_DATE AND scheduled_date <= CURRENT_DATE + INTERVAL '7 days' AND status = 'scheduled' THEN 1 END) as upcoming_week,
        COUNT(CASE WHEN priority = 'critical' AND status IN ('scheduled', 'in_progress') THEN 1 END) as critical_priority
      FROM maintenance
    `);

    res.json(stats.rows[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Get overdue maintenance
router.get('/overdue/list', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT m.*,
             a.name as asset_name,
             a.type as asset_type,
             u.name as assigned_to_name,
             CURRENT_DATE - m.scheduled_date as days_overdue
      FROM maintenance m
      JOIN assets a ON m.asset_id = a.id
      LEFT JOIN users u ON m.assigned_to = u.id
      WHERE m.scheduled_date < CURRENT_DATE
      AND m.status IN ('scheduled', 'in_progress')
      ORDER BY m.scheduled_date ASC
    `);

    res.json(result.rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

export default router;
