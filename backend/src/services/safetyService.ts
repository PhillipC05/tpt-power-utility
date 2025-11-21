import pool from '../config/database';
import { notificationService } from './notificationService';

interface SafetyLimit {
  id: number;
  asset_id: number;
  parameter: string;
  min_value: number | null;
  max_value: number | null;
  warning_min: number | null;
  warning_max: number | null;
  critical_min: number | null;
  critical_max: number | null;
  unit: string;
  enabled: boolean;
  auto_shutdown: boolean;
  description: string;
  created_by: number;
}

interface MonitoringData {
  id: number;
  asset_id: number;
  voltage?: number;
  current?: number;
  power?: number;
  temperature?: number;
  frequency?: number;
  vibration?: number;
  wind_speed?: number;
  rotor_speed?: number;
  water_flow?: number;
  water_level?: number;
  temperature_steam?: number;
  temperature_oil?: number;
  temperature_exhaust?: number;
  pressure_fuel?: number;
  voltage_dc?: number;
  current_dc?: number;
  temperature_module?: number;
  temperature_gearbox?: number;
  temperature_water?: number;
  voltage_primary?: number;
  voltage_secondary?: number;
  current_primary?: number;
  current_secondary?: number;
  power_output?: number;
  timestamp: string;
}

interface SafetyIncident {
  id: number;
  asset_id: number;
  limit_id: number;
  parameter: string;
  actual_value: number;
  threshold_value: number;
  threshold_type: string;
  severity: 'warning' | 'critical';
  status: 'active' | 'acknowledged' | 'resolved';
  monitoring_data_id: number;
}

class SafetyService {
  /**
   * Check monitoring data against safety limits and create incidents if violations occur
   */
  async checkSafetyLimits(monitoringData: MonitoringData): Promise<SafetyIncident[]> {
    const incidents: SafetyIncident[] = [];

    try {
      // Get all safety limits for this asset
      const limits = await this.getSafetyLimitsForAsset(monitoringData.asset_id);

      for (const limit of limits) {
        if (!limit.enabled) continue;

        const violations = this.checkParameterAgainstLimit(monitoringData, limit);
        for (const violation of violations) {
          const incident = await this.createSafetyIncident({
            asset_id: monitoringData.asset_id,
            limit_id: limit.id,
            parameter: limit.parameter,
            actual_value: violation.actualValue,
            threshold_value: violation.thresholdValue,
            threshold_type: violation.thresholdType,
            severity: violation.severity,
            monitoring_data_id: monitoringData.id
          });

          incidents.push(incident);

          // Trigger emergency procedures if critical and auto-shutdown enabled
          if (violation.severity === 'critical' && limit.auto_shutdown) {
            await this.triggerEmergencyProcedure(monitoringData.asset_id, limit, violation);
          }

          // Send notifications
          await this.notifySafetyIncident(incident, monitoringData, limit);
        }
      }
    } catch (error) {
      console.error('Error checking safety limits:', error);
    }

    return incidents;
  }

  /**
   * Get all safety limits for a specific asset
   */
  private async getSafetyLimitsForAsset(assetId: number): Promise<SafetyLimit[]> {
    const query = `
      SELECT * FROM safety_limits
      WHERE asset_id = $1 AND enabled = true
      ORDER BY parameter
    `;
    const result = await pool.query(query, [assetId]);
    return result.rows;
  }

  /**
   * Check a parameter value against its safety limits
   */
  private checkParameterAgainstLimit(data: MonitoringData, limit: SafetyLimit): Array<{
    actualValue: number;
    thresholdValue: number;
    thresholdType: string;
    severity: 'warning' | 'critical';
  }> {
    const violations: Array<{
      actualValue: number;
      thresholdValue: number;
      thresholdType: string;
      severity: 'warning' | 'critical';
    }> = [];
    const value = (data as any)[limit.parameter];

    if (value === null || value === undefined) return violations;

    // Check critical limits first (higher priority)
    if (limit.critical_min !== null && value < limit.critical_min) {
      violations.push({
        actualValue: value,
        thresholdValue: limit.critical_min,
        thresholdType: 'critical_min',
        severity: 'critical'
      });
    }

    if (limit.critical_max !== null && value > limit.critical_max) {
      violations.push({
        actualValue: value,
        thresholdValue: limit.critical_max,
        thresholdType: 'critical_max',
        severity: 'critical'
      });
    }

    // Check warning limits
    if (limit.warning_min !== null && value < limit.warning_min) {
      violations.push({
        actualValue: value,
        thresholdValue: limit.warning_min,
        thresholdType: 'warning_min',
        severity: 'warning'
      });
    }

    if (limit.warning_max !== null && value > limit.warning_max) {
      violations.push({
        actualValue: value,
        thresholdValue: limit.warning_max,
        thresholdType: 'warning_max',
        severity: 'warning'
      });
    }

    return violations;
  }

  /**
   * Create a safety incident record
   */
  private async createSafetyIncident(incidentData: Omit<SafetyIncident, 'id' | 'status'>): Promise<SafetyIncident> {
    const query = `
      INSERT INTO safety_incidents
      (asset_id, limit_id, parameter, actual_value, threshold_value, threshold_type, severity, monitoring_data_id)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING *
    `;

    const values = [
      incidentData.asset_id,
      incidentData.limit_id,
      incidentData.parameter,
      incidentData.actual_value,
      incidentData.threshold_value,
      incidentData.threshold_type,
      incidentData.severity,
      incidentData.monitoring_data_id
    ];

    const result = await pool.query(query, values);
    return result.rows[0];
  }

  /**
   * Trigger emergency procedures for critical safety violations
   */
  private async triggerEmergencyProcedure(assetId: number, limit: SafetyLimit, violation: any): Promise<void> {
    try {
      // Get asset information
      const assetResult = await pool.query('SELECT id, name, type FROM assets WHERE id = $1', [assetId]);
      const asset = assetResult.rows[0];

      // Log emergency action
      console.log(`🚨 EMERGENCY: Triggering auto-shutdown for ${asset.name} - ${limit.parameter} violation`);

      // In a real system, this would:
      // 1. Send commands to protective relays
      // 2. Trip breakers
      // 3. Isolate equipment
      // 4. Start backup systems

      // For now, create an alert and log the action
      await pool.query(`
        INSERT INTO alerts (asset_id, type, message, severity)
        VALUES ($1, $2, $3, $4)
      `, [
        assetId,
        'emergency_shutdown',
        `EMERGENCY SHUTDOWN: ${limit.parameter} exceeded safety limits (${violation.actualValue} ${limit.unit})`,
        'critical'
      ]);

      // Log the emergency action
      await pool.query(`
        INSERT INTO audit_logs (user_id, action, resource_type, resource_id, details)
        VALUES ($1, $2, $3, $4, $5)
      `, [
        null, // system action
        'emergency_shutdown_triggered',
        'asset',
        assetId,
        JSON.stringify({
          parameter: limit.parameter,
          actual_value: violation.actualValue,
          threshold: violation.thresholdValue,
          limit_description: limit.description
        })
      ]);

    } catch (error) {
      console.error('Error triggering emergency procedure:', error);
    }
  }

  /**
   * Send notifications for safety incidents
   */
  private async notifySafetyIncident(incident: SafetyIncident, monitoringData: MonitoringData, limit: SafetyLimit): Promise<void> {
    try {
      // Get asset information
      const assetResult = await pool.query('SELECT id, name, type FROM assets WHERE id = $1', [monitoringData.asset_id]);
      const asset = assetResult.rows[0];

      const subject = `${incident.severity.toUpperCase()} Safety Incident: ${asset.name}`;
      const message = `
        Safety Incident Alert:

        Asset: ${asset.name} (${asset.type})
        Parameter: ${limit.parameter} (${limit.unit})
        Actual Value: ${incident.actual_value}
        Threshold: ${incident.threshold_value} (${incident.threshold_type})
        Severity: ${incident.severity.toUpperCase()}
        Time: ${new Date(monitoringData.timestamp).toLocaleString()}

        ${limit.description}

        Please take immediate action to resolve this safety concern.
      `;

      // Send notifications using the public methods
      const phoneMessage = `SAFETY INCIDENT: ${asset.name} - ${limit.parameter} violation`;

      // Send to regular users based on severity (with restricted user control)
      await notificationService.sendSafetyIncidentNotification(
        subject,
        message,
        incident.severity,
        phoneMessage,
        {
          assetId: monitoringData.asset_id,
          assetType: asset.type,
          incidentType: incident.severity === 'critical' ? 'critical' : 'warning',
          parameter: limit.parameter
        }
      );

      // Send to emergency contacts for critical incidents
      if (incident.severity === 'critical') {
        await notificationService.sendEmergencyNotification(subject, message, phoneMessage);
      }

    } catch (error) {
      console.error('Error sending safety incident notifications:', error);
    }
  }

  /**
   * Get emergency contacts
   */
  private async getEmergencyContacts() {
    const query = `SELECT * FROM emergency_contacts ORDER BY priority, name`;
    const result = await pool.query(query);
    return result.rows;
  }

  /**
   * Get active safety incidents
   */
  async getActiveSafetyIncidents(): Promise<any[]> {
    const query = `
      SELECT si.*, a.name as asset_name, a.type as asset_type,
             sl.unit, sl.description as limit_description
      FROM safety_incidents si
      JOIN assets a ON si.asset_id = a.id
      JOIN safety_limits sl ON si.limit_id = sl.id
      WHERE si.status = 'active'
      ORDER BY si.severity DESC, si.created_at DESC
    `;
    const result = await pool.query(query);
    return result.rows;
  }

  /**
   * Acknowledge a safety incident
   */
  async acknowledgeSafetyIncident(incidentId: number, userId: number): Promise<void> {
    const query = `
      UPDATE safety_incidents
      SET status = 'acknowledged', acknowledged_by = $1, acknowledged_at = CURRENT_TIMESTAMP
      WHERE id = $2
    `;
    await pool.query(query, [userId, incidentId]);
  }

  /**
   * Resolve a safety incident
   */
  async resolveSafetyIncident(incidentId: number, userId: number, actionsTaken?: string): Promise<void> {
    const query = `
      UPDATE safety_incidents
      SET status = 'resolved', resolved_by = $1, resolved_at = CURRENT_TIMESTAMP,
          actions_taken = $2
      WHERE id = $3
    `;
    await pool.query(query, [userId, actionsTaken || '', incidentId]);
  }

  /**
   * Get safety limits for an asset
   */
  async getSafetyLimits(assetId: number): Promise<SafetyLimit[]> {
    return this.getSafetyLimitsForAsset(assetId);
  }

  /**
   * Update safety limits for an asset
   */
  async updateSafetyLimit(limitId: number, updates: Partial<SafetyLimit>): Promise<void> {
    const fields = [];
    const values = [];
    let paramCount = 1;

    for (const [key, value] of Object.entries(updates)) {
      if (value !== undefined) {
        fields.push(`${key} = $${paramCount}`);
        values.push(value);
        paramCount++;
      }
    }

    if (fields.length === 0) return;

    const query = `
      UPDATE safety_limits
      SET ${fields.join(', ')}, updated_at = CURRENT_TIMESTAMP
      WHERE id = $${paramCount}
    `;
    values.push(limitId);

    await pool.query(query, values);
  }

  /**
   * Create new safety limit
   */
  async createSafetyLimit(limitData: Omit<SafetyLimit, 'id' | 'created_at' | 'updated_at'>): Promise<SafetyLimit> {
    const query = `
      INSERT INTO safety_limits
      (asset_id, parameter, min_value, max_value, warning_min, warning_max,
       critical_min, critical_max, unit, enabled, auto_shutdown, description, created_by)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
      RETURNING *
    `;

    const values = [
      limitData.asset_id,
      limitData.parameter,
      limitData.min_value,
      limitData.max_value,
      limitData.warning_min,
      limitData.warning_max,
      limitData.critical_min,
      limitData.critical_max,
      limitData.unit,
      limitData.enabled,
      limitData.auto_shutdown,
      limitData.description,
      limitData.created_by
    ];

    const result = await pool.query(query, values);
    return result.rows[0];
  }
}

export const safetyService = new SafetyService();
