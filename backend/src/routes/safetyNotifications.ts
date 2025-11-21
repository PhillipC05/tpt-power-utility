import express from 'express';
import pool from '../config/database';

const router = express.Router();

// Get all safety notification groups
router.get('/safety-notification-groups', async (req, res) => {
  try {
    const query = `
      SELECT sng.*, u.name as created_by_name
      FROM safety_notification_groups sng
      LEFT JOIN users u ON sng.created_by = u.id
      ORDER BY sng.name
    `;
    const result = await pool.query(query);
    res.json(result.rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Create safety notification group
router.post('/safety-notification-groups', async (req, res) => {
  try {
    const { name, description, incident_types, asset_types, severity_levels, is_restricted, created_by } = req.body;

    const query = `
      INSERT INTO safety_notification_groups
      (name, description, incident_types, asset_types, severity_levels, is_restricted, created_by)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING *
    `;

    const values = [name, description, JSON.stringify(incident_types), JSON.stringify(asset_types), JSON.stringify(severity_levels), is_restricted, created_by];
    const result = await pool.query(query, values);
    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Update safety notification group
router.put('/safety-notification-groups/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { name, description, incident_types, asset_types, severity_levels, is_restricted } = req.body;

    const query = `
      UPDATE safety_notification_groups
      SET name = $1, description = $2, incident_types = $3, asset_types = $4,
          severity_levels = $5, is_restricted = $6, updated_at = CURRENT_TIMESTAMP
      WHERE id = $7
      RETURNING *
    `;

    const values = [name, description, JSON.stringify(incident_types), JSON.stringify(asset_types), JSON.stringify(severity_levels), is_restricted, id];
    const result = await pool.query(query, values);

    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Notification group not found' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Delete safety notification group
router.delete('/safety-notification-groups/:id', async (req, res) => {
  try {
    const { id } = req.params;

    // First delete all group members
    await pool.query('DELETE FROM safety_group_members WHERE group_id = $1', [id]);

    // Then delete the group
    const result = await pool.query('DELETE FROM safety_notification_groups WHERE id = $1 RETURNING *', [id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Notification group not found' });
    }

    res.json({ message: 'Notification group deleted successfully' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Get group members
router.get('/safety-notification-groups/:groupId/members', async (req, res) => {
  try {
    const { groupId } = req.params;

    const query = `
      SELECT sgm.*, u.name as user_name, u.email as user_email
      FROM safety_group_members sgm
      JOIN users u ON sgm.user_id = u.id
      WHERE sgm.group_id = $1 AND sgm.is_active = true
      ORDER BY sgm.notification_priority, u.name
    `;

    const result = await pool.query(query, [groupId]);
    res.json(result.rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Add member to group
router.post('/safety-notification-groups/:groupId/members', async (req, res) => {
  try {
    const { groupId } = req.params;
    const { user_id, role_in_group, notification_priority, added_by } = req.body;

    // Check if user is already in the group
    const existingMember = await pool.query(
      'SELECT id FROM safety_group_members WHERE group_id = $1 AND user_id = $2',
      [groupId, user_id]
    );

    if (existingMember.rows.length > 0) {
      return res.status(400).json({ message: 'User is already a member of this group' });
    }

    const query = `
      INSERT INTO safety_group_members
      (group_id, user_id, role_in_group, notification_priority, added_by)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING *
    `;

    const values = [groupId, user_id, role_in_group || 'member', notification_priority || 1, added_by];
    const result = await pool.query(query, values);
    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Remove member from group
router.delete('/safety-notification-groups/:groupId/members/:memberId', async (req, res) => {
  try {
    const { memberId } = req.params;

    const result = await pool.query('DELETE FROM safety_group_members WHERE id = $1 RETURNING *', [memberId]);

    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Group member not found' });
    }

    res.json({ message: 'Member removed from group successfully' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Get user safety preferences
router.get('/user-preferences/:userId/safety', async (req, res) => {
  try {
    const { userId } = req.params;

    const query = 'SELECT safety_notification_settings FROM user_preferences WHERE user_id = $1';
    const result = await pool.query(query, [userId]);

    if (result.rows.length === 0) {
      // Return default preferences
      return res.json({
        safety_notification_settings: {
          enabled: true,
          critical_incidents: true,
          warning_incidents: false,
          emergency_shutdowns: true,
          notification_methods: ['email'],
          quiet_hours: { start: '22:00', end: '06:00' },
        }
      });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Update user safety preferences
router.put('/user-preferences/:userId/safety', async (req, res) => {
  try {
    const { userId } = req.params;
    const { safety_notification_settings } = req.body;

    // Check if user preferences exist
    const existingPrefs = await pool.query('SELECT id FROM user_preferences WHERE user_id = $1', [userId]);

    if (existingPrefs.rows.length === 0) {
      // Create new preferences
      const insertQuery = `
        INSERT INTO user_preferences (user_id, safety_notification_settings)
        VALUES ($1, $2)
        RETURNING *
      `;
      const insertResult = await pool.query(insertQuery, [userId, JSON.stringify(safety_notification_settings)]);
      return res.json(insertResult.rows[0]);
    } else {
      // Update existing preferences
      const updateQuery = `
        UPDATE user_preferences
        SET safety_notification_settings = $1, updated_at = CURRENT_TIMESTAMP
        WHERE user_id = $2
        RETURNING *
      `;
      const updateResult = await pool.query(updateQuery, [JSON.stringify(safety_notification_settings), userId]);
      return res.json(updateResult.rows[0]);
    }
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Get all users (for group member selection)
router.get('/users', async (req, res) => {
  try {
    const query = 'SELECT id, name, email, role FROM users ORDER BY name';
    const result = await pool.query(query);
    res.json(result.rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

export default router;
