import express from 'express';
import { auditService } from '../services/auditService';
import { requireRole } from '../middleware/auth';

const router = express.Router();

// Get audit logs (admin only)
router.get('/', requireRole(['admin']), async (req, res) => {
  try {
    const {
      user_id,
      action,
      resource_type,
      resource_id,
      start_date,
      end_date,
      limit = 50,
      offset = 0
    } = req.query;

    const filters = {
      user_id: user_id ? parseInt(user_id as string) : undefined,
      action: action as string,
      resource_type: resource_type as string,
      resource_id: resource_id ? parseInt(resource_id as string) : undefined,
      start_date: start_date as string,
      end_date: end_date as string,
      limit: parseInt(limit as string),
      offset: parseInt(offset as string)
    };

    const logs = await auditService.getAuditLogs(filters);
    res.json(logs);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Get audit statistics (admin only)
router.get('/stats', requireRole(['admin']), async (req, res) => {
  try {
    const stats = await auditService.getAuditStats();
    res.json(stats);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Get audit log by ID (admin only)
router.get('/:id', requireRole(['admin']), async (req, res) => {
  try {
    const { id } = req.params;
    const logs = await auditService.getAuditLogs({ limit: 1 });
    const log = logs.find(l => l.id === parseInt(id));

    if (!log) {
      return res.status(404).json({ message: 'Audit log not found' });
    }

    res.json(log);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

export default router;
