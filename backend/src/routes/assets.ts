import express from 'express';
import pool from '../config/database';
import { validateRequest, assetSchemas } from '../middleware/validation';
import { strictRateLimit } from '../middleware/rateLimit';
import { auditAssetActions } from '../middleware/audit';

const router = express.Router();

// Get all assets with pagination
router.get('/', async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 50));
    const offset = (page - 1) * limit;

    // Get total count
    const countResult = await pool.query('SELECT COUNT(*) as total FROM assets');
    const total = parseInt(countResult.rows[0].total);
    const totalPages = Math.ceil(total / limit);

    // Get paginated assets
    const assets = await pool.query(`
      SELECT a.*, u.name as created_by_name
      FROM assets a
      LEFT JOIN users u ON a.created_by = u.id
      ORDER BY a.created_at DESC
      LIMIT $1 OFFSET $2
    `, [limit, offset]);

    res.json({
      data: assets.rows,
      total,
      page,
      limit,
      totalPages
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Get asset by ID
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const asset = await pool.query(`
      SELECT a.*, u.name as created_by_name
      FROM assets a
      LEFT JOIN users u ON a.created_by = u.id
      WHERE a.id = $1
    `, [id]);

    if (asset.rows.length === 0) {
      return res.status(404).json({ message: 'Asset not found' });
    }

    res.json(asset.rows[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Create asset
router.post('/', validateRequest(assetSchemas.create), auditAssetActions, async (req, res) => {
  try {
    const {
      name,
      type,
      location,
      status,
      specifications,
      maintenance_schedule,
      created_by
    } = req.body;

    const newAsset = await pool.query(`
      INSERT INTO assets (name, type, location, status, specifications, maintenance_schedule, created_by)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING *
    `, [name, type, location, status || 'active', specifications, maintenance_schedule, created_by]);

    res.status(201).json(newAsset.rows[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Update asset
router.put('/:id', validateRequest(assetSchemas.update), auditAssetActions, async (req, res) => {
  try {
    const { id } = req.params;
    const {
      name,
      type,
      location,
      status,
      specifications,
      maintenance_schedule
    } = req.body;

    const updatedAsset = await pool.query(`
      UPDATE assets
      SET name = $1, type = $2, location = $3, status = $4, specifications = $5, maintenance_schedule = $6, updated_at = CURRENT_TIMESTAMP
      WHERE id = $7
      RETURNING *
    `, [name, type, location, status, specifications, maintenance_schedule, id]);

    if (updatedAsset.rows.length === 0) {
      return res.status(404).json({ message: 'Asset not found' });
    }

    res.json(updatedAsset.rows[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Delete asset
router.delete('/:id', auditAssetActions, async (req, res) => {
  try {
    const { id } = req.params;
    const deletedAsset = await pool.query('DELETE FROM assets WHERE id = $1 RETURNING *', [id]);

    if (deletedAsset.rows.length === 0) {
      return res.status(404).json({ message: 'Asset not found' });
    }

    res.json({ message: 'Asset deleted successfully' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Get assets by type
router.get('/type/:type', async (req, res) => {
  try {
    const { type } = req.params;
    const assets = await pool.query('SELECT * FROM assets WHERE type = $1 ORDER BY created_at DESC', [type]);
    res.json(assets.rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

export default router;
