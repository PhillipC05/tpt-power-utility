import pool from '../config/database';

export interface AuditLogEntry {
  id?: number;
  user_id: number;
  action: string;
  resource_type: string;
  resource_id?: number;
  details?: any;
  ip_address?: string;
  user_agent?: string;
  created_at?: string;
}

class AuditService {
  async logActivity(entry: Omit<AuditLogEntry, 'id' | 'created_at'>) {
    try {
      const result = await pool.query(`
        INSERT INTO audit_logs (user_id, action, resource_type, resource_id, details, ip_address, user_agent)
        VALUES ($1, $2, $3, $4, $5, $6, $7)
        RETURNING *
      `, [
        entry.user_id,
        entry.action,
        entry.resource_type,
        entry.resource_id || null,
        entry.details ? JSON.stringify(entry.details) : null,
        entry.ip_address || null,
        entry.user_agent || null
      ]);

      return result.rows[0];
    } catch (error) {
      console.error('Failed to log audit activity:', error);
      // Don't throw error to avoid breaking the main flow
    }
  }

  async getAuditLogs(filters: {
    user_id?: number;
    action?: string;
    resource_type?: string;
    resource_id?: number;
    start_date?: string;
    end_date?: string;
    limit?: number;
    offset?: number;
  } = {}) {
    try {
      let query = `
        SELECT al.*,
               u.name as user_name,
               u.email as user_email
        FROM audit_logs al
        JOIN users u ON al.user_id = u.id
        WHERE 1=1
      `;

      const params = [];
      const conditions = [];

      if (filters.user_id) {
        conditions.push(`al.user_id = $${params.length + 1}`);
        params.push(filters.user_id);
      }

      if (filters.action) {
        conditions.push(`al.action = $${params.length + 1}`);
        params.push(filters.action);
      }

      if (filters.resource_type) {
        conditions.push(`al.resource_type = $${params.length + 1}`);
        params.push(filters.resource_type);
      }

      if (filters.resource_id) {
        conditions.push(`al.resource_id = $${params.length + 1}`);
        params.push(filters.resource_id);
      }

      if (filters.start_date) {
        conditions.push(`al.created_at >= $${params.length + 1}`);
        params.push(filters.start_date);
      }

      if (filters.end_date) {
        conditions.push(`al.created_at <= $${params.length + 1}`);
        params.push(filters.end_date);
      }

      if (conditions.length > 0) {
        query += ' AND ' + conditions.join(' AND ');
      }

      query += ' ORDER BY al.created_at DESC';

      if (filters.limit) {
        query += ` LIMIT $${params.length + 1}`;
        params.push(filters.limit);
      }

      if (filters.offset) {
        query += ` OFFSET $${params.length + 1}`;
        params.push(filters.offset);
      }

      const result = await pool.query(query, params);
      return result.rows;
    } catch (error) {
      console.error('Failed to get audit logs:', error);
      throw error;
    }
  }

  async getAuditStats() {
    try {
      const stats = await pool.query(`
        SELECT
          COUNT(*) as total_logs,
          COUNT(DISTINCT user_id) as unique_users,
          COUNT(CASE WHEN created_at >= CURRENT_DATE - INTERVAL '24 hours' THEN 1 END) as logs_last_24h,
          COUNT(CASE WHEN created_at >= CURRENT_DATE - INTERVAL '7 days' THEN 1 END) as logs_last_7d
        FROM audit_logs
        WHERE created_at >= CURRENT_DATE - INTERVAL '30 days'
      `);

      return stats.rows[0];
    } catch (error) {
      console.error('Failed to get audit stats:', error);
      throw error;
    }
  }
}

export const auditService = new AuditService();
