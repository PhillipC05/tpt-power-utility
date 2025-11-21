import express from 'express';
import pool from '../config/database';

const router = express.Router();

// Get asset utilization report
router.get('/utilization', async (req, res) => {
  try {
    const { startDate, endDate, assetType } = req.query;

    let query = `
      SELECT
        a.name,
        a.type,
        COUNT(m.id) as readings_count,
        AVG(m.power) as avg_power,
        MAX(m.power) as max_power,
        MIN(m.power) as min_power,
        AVG(m.voltage) as avg_voltage,
        AVG(m.temperature) as avg_temperature
      FROM assets a
      LEFT JOIN monitoring_data m ON a.id = m.asset_id
    `;

    const params = [];
    const conditions = [];

    if (startDate) {
      conditions.push(`m.timestamp >= $${params.length + 1}`);
      params.push(startDate);
    }

    if (endDate) {
      conditions.push(`m.timestamp <= $${params.length + 1}`);
      params.push(endDate);
    }

    if (assetType) {
      conditions.push(`a.type = $${params.length + 1}`);
      params.push(assetType);
    }

    if (conditions.length > 0) {
      query += ' WHERE ' + conditions.join(' AND ');
    }

    query += ' GROUP BY a.id, a.name, a.type ORDER BY a.name';

    const report = await pool.query(query, params);
    res.json(report.rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Get maintenance report
router.get('/maintenance', async (req, res) => {
  try {
    const { status, priority } = req.query;

    let query = `
      SELECT
        a.name as asset_name,
        a.type as asset_type,
        m.scheduled_date,
        m.completed_date,
        m.description,
        m.status,
        m.priority,
        u.name as assigned_to
      FROM maintenance m
      JOIN assets a ON m.asset_id = a.id
      LEFT JOIN users u ON m.assigned_to = u.id
    `;

    const params = [];
    const conditions = [];

    if (status) {
      conditions.push(`m.status = $${params.length + 1}`);
      params.push(status);
    }

    if (priority) {
      conditions.push(`m.priority = $${params.length + 1}`);
      params.push(priority);
    }

    if (conditions.length > 0) {
      query += ' WHERE ' + conditions.join(' AND ');
    }

    query += ' ORDER BY m.scheduled_date DESC';

    const report = await pool.query(query, params);
    res.json(report.rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Get alert summary report
router.get('/alerts/summary', async (req, res) => {
  try {
    const { startDate, endDate } = req.query;

    let query = `
      SELECT
        a.type,
        COUNT(*) as total_alerts,
        COUNT(CASE WHEN severity = 'critical' THEN 1 END) as critical_alerts,
        COUNT(CASE WHEN severity = 'high' THEN 1 END) as high_alerts,
        COUNT(CASE WHEN severity = 'medium' THEN 1 END) as medium_alerts,
        COUNT(CASE WHEN severity = 'low' THEN 1 END) as low_alerts,
        COUNT(CASE WHEN status = 'resolved' THEN 1 END) as resolved_alerts,
        AVG(EXTRACT(EPOCH FROM (resolved_at - created_at))/3600) as avg_resolution_hours
      FROM alerts al
      JOIN assets a ON al.asset_id = a.id
    `;

    const params = [];
    const conditions = [];

    if (startDate) {
      conditions.push(`al.created_at >= $${params.length + 1}`);
      params.push(startDate);
    }

    if (endDate) {
      conditions.push(`al.created_at <= $${params.length + 1}`);
      params.push(endDate);
    }

    if (conditions.length > 0) {
      query += ' WHERE ' + conditions.join(' AND ');
    }

    query += ' GROUP BY a.type ORDER BY total_alerts DESC';

    const report = await pool.query(query, params);
    res.json(report.rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Get system performance report
router.get('/performance', async (req, res) => {
  try {
    const { hours = 24 } = req.query;

    const report = await pool.query(`
      SELECT
        DATE_TRUNC('hour', timestamp) as hour,
        COUNT(*) as total_readings,
        AVG(voltage) as avg_voltage,
        AVG(current) as avg_current,
        AVG(power) as avg_power,
        AVG(temperature) as avg_temperature,
        COUNT(CASE WHEN status != 'normal' THEN 1 END) as abnormal_readings
      FROM monitoring_data
      WHERE timestamp >= NOW() - INTERVAL '${hours} hours'
      GROUP BY DATE_TRUNC('hour', timestamp)
      ORDER BY hour DESC
    `);

    res.json(report.rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Export report as CSV
router.get('/export/:type', async (req, res) => {
  try {
    const { type } = req.params;
    const { format = 'json' } = req.query;

    let data;
    let filename;

    switch (type) {
      case 'utilization':
        data = await pool.query(`
          SELECT a.name, a.type, COUNT(m.id) as readings, AVG(m.power) as avg_power
          FROM assets a
          LEFT JOIN monitoring_data m ON a.id = m.asset_id
          GROUP BY a.id, a.name, a.type
        `);
        filename = 'asset_utilization_report';
        break;
      case 'alerts':
        data = await pool.query(`
          SELECT a.name as asset_name, al.type, al.severity, al.message, al.created_at
          FROM alerts al
          JOIN assets a ON al.asset_id = a.id
          ORDER BY al.created_at DESC
        `);
        filename = 'alerts_report';
        break;
      default:
        return res.status(400).json({ message: 'Invalid report type' });
    }

    if (format === 'csv') {
      // Convert to CSV format
      const csvData = convertToCSV(data.rows);
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename=${filename}.csv`);
      res.send(csvData);
    } else {
      res.json(data.rows);
    }
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Helper function to convert data to CSV
const convertToCSV = (data: any[]) => {
  if (data.length === 0) return '';

  const headers = Object.keys(data[0]);
  const csvRows = [];

  // Add headers
  csvRows.push(headers.join(','));

  // Add data rows
  for (const row of data) {
    const values = headers.map(header => {
      const value = row[header];
      // Escape commas and quotes in values
      if (typeof value === 'string' && (value.includes(',') || value.includes('"'))) {
        return `"${value.replace(/"/g, '""')}"`;
      }
      return value || '';
    });
    csvRows.push(values.join(','));
  }

  return csvRows.join('\n');
};

export default router;
