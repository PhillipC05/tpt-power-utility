import nodemailer from 'nodemailer';
import twilio from 'twilio';
import pool from '../config/database';

interface AlertData {
  id: number;
  asset_id: number;
  type: string;
  message: string;
  severity: string;
  created_at: string;
}

interface AssetData {
  id: number;
  name: string;
  type: string;
}

class NotificationService {
  private emailTransporter: nodemailer.Transporter;
  private twilioClient: twilio.Twilio | null = null;

  constructor() {
    // Email configuration
    this.emailTransporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST || 'smtp.gmail.com',
      port: parseInt(process.env.SMTP_PORT || '587'),
      secure: false,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS
      }
    });

    // SMS configuration (Twilio)
    if (process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN) {
      this.twilioClient = twilio(
        process.env.TWILIO_ACCOUNT_SID,
        process.env.TWILIO_AUTH_TOKEN
      );
    }
  }

  async sendAlertNotification(alert: AlertData, asset: AssetData) {
    try {
      // Get users who should receive notifications
      const users = await this.getNotificationRecipients(alert.severity);

      const subject = `Power Utility Alert: ${alert.severity.toUpperCase()} - ${asset.name}`;
      const message = `
        Alert Details:
        Asset: ${asset.name} (${asset.type})
        Type: ${alert.type}
        Severity: ${alert.severity}
        Message: ${alert.message}
        Time: ${new Date(alert.created_at).toLocaleString()}

        Please check the system immediately.
      `;

      // Send email notifications
      for (const user of users) {
        if (user.email) {
          await this.sendEmail(user.email, subject, message);
        }

        // Send SMS for critical alerts
        if (alert.severity === 'critical' && user.phone && this.twilioClient) {
          await this.sendSMS(user.phone, `CRITICAL ALERT: ${asset.name} - ${alert.message}`);
        }
      }

      console.log(`Alert notifications sent for alert ${alert.id}`);
    } catch (error) {
      console.error('Failed to send alert notifications:', error);
    }
  }

  async sendMaintenanceReminder(asset: AssetData, maintenanceDate: Date, description: string) {
    try {
      const users = await this.getMaintenanceNotificationRecipients();

      const subject = `Maintenance Reminder: ${asset.name}`;
      const message = `
        Maintenance Reminder:
        Asset: ${asset.name} (${asset.type})
        Scheduled Date: ${maintenanceDate.toLocaleDateString()}
        Description: ${description}

        Please schedule maintenance accordingly.
      `;

      for (const user of users) {
        if (user.email) {
          await this.sendEmail(user.email, subject, message);
        }
      }

      console.log(`Maintenance reminder sent for asset ${asset.id}`);
    } catch (error) {
      console.error('Failed to send maintenance reminder:', error);
    }
  }

  private async sendEmail(to: string, subject: string, text: string) {
    try {
      await this.emailTransporter.sendMail({
        from: process.env.SMTP_FROM || 'alerts@powerutility.com',
        to,
        subject,
        text
      });
    } catch (error) {
      console.error(`Failed to send email to ${to}:`, error);
      throw error;
    }
  }

  private async sendSMS(to: string, message: string) {
    if (!this.twilioClient) {
      console.warn('Twilio not configured, skipping SMS');
      return;
    }

    try {
      await this.twilioClient.messages.create({
        body: message,
        from: process.env.TWILIO_PHONE_NUMBER,
        to
      });
    } catch (error) {
      console.error(`Failed to send SMS to ${to}:`, error);
      throw error;
    }
  }

  private async getNotificationRecipients(severity: string) {
    // Get users based on severity and their notification preferences
    const query = `
      SELECT u.id, u.email, u.name,
             up.phone, up.notification_preferences
      FROM users u
      LEFT JOIN user_preferences up ON u.id = up.user_id
      WHERE u.role IN ('admin', 'operator')
      AND (up.notification_preferences IS NULL OR
           up.notification_preferences->>'alerts' = 'true')
      AND (up.notification_preferences IS NULL OR
           up.notification_preferences->>'${severity}_alerts' != 'false')
    `;

    const result = await pool.query(query);
    return result.rows;
  }

  private async getMaintenanceNotificationRecipients() {
    // Get users who want maintenance notifications
    const query = `
      SELECT u.id, u.email, u.name
      FROM users u
      LEFT JOIN user_preferences up ON u.id = up.user_id
      WHERE u.role IN ('admin', 'operator')
      AND (up.notification_preferences IS NULL OR
           up.notification_preferences->>'maintenance' = 'true')
    `;

    const result = await pool.query(query);
    return result.rows;
  }

  /**
   * Public method to send safety incident notifications with restricted user control
   */
  async sendSafetyIncidentNotification(
    subject: string,
    message: string,
    severity: 'warning' | 'critical',
    phoneMessage?: string,
    incidentDetails?: {
      assetId: number;
      assetType: string;
      incidentType: string;
      parameter?: string;
    }
  ): Promise<void> {
    try {
      // Check for restricted notification groups first
      const restrictedUsers = await this.getRestrictedNotificationRecipients(incidentDetails, severity);

      if (restrictedUsers.length > 0) {
        // Send only to restricted group members
        await this.sendToRestrictedUsers(restrictedUsers, subject, message, phoneMessage);
      } else {
        // Send to all users based on their preferences
        const users = await this.getSafetyNotificationRecipients(severity);
        await this.sendToUsersWithPreferences(users, subject, message, severity, phoneMessage);
      }
    } catch (error) {
      console.error('Error sending safety incident notification:', error);
    }
  }

  /**
   * Get users from restricted notification groups for specific incident types
   */
  private async getRestrictedNotificationRecipients(
    incidentDetails?: { assetId: number; assetType: string; incidentType: string; parameter?: string },
    severity?: string
  ): Promise<any[]> {
    if (!incidentDetails) return [];

    try {
      const query = `
        SELECT DISTINCT u.id, u.email, u.name, up.phone,
               sgm.notification_priority, sgm.role_in_group
        FROM safety_notification_groups sng
        JOIN safety_group_members sgm ON sng.id = sgm.group_id
        JOIN users u ON sgm.user_id = u.id
        LEFT JOIN user_preferences up ON u.id = up.user_id
        WHERE sng.is_restricted = true
        AND sgm.is_active = true
        AND (
          sng.incident_types @> $1 OR sng.incident_types @> '["all"]'
        )
        AND (
          sng.asset_types @> $2 OR sng.asset_types @> '["all"]'
        )
        AND (
          sng.severity_levels @> $3 OR sng.severity_levels @> '["all"]'
        )
        ORDER BY sgm.notification_priority, sgm.role_in_group
      `;

      const incidentTypes = JSON.stringify([incidentDetails.incidentType]);
      const assetTypes = JSON.stringify([incidentDetails.assetType]);
      const severityLevels = JSON.stringify([severity]);

      const result = await pool.query(query, [incidentTypes, assetTypes, severityLevels]);
      return result.rows;
    } catch (error) {
      console.error('Error getting restricted notification recipients:', error);
      return [];
    }
  }

  /**
   * Get users who should receive safety notifications based on their preferences
   */
  private async getSafetyNotificationRecipients(severity: 'warning' | 'critical'): Promise<any[]> {
    try {
      const query = `
        SELECT u.id, u.email, u.name, up.phone,
               up.safety_notification_settings
        FROM users u
        LEFT JOIN user_preferences up ON u.id = up.user_id
        WHERE u.role IN ('admin', 'operator')
        AND (
          up.safety_notification_settings IS NULL OR
          up.safety_notification_settings->>'enabled' = 'true'
        )
        AND (
          up.safety_notification_settings IS NULL OR
          up.safety_notification_settings->>'${severity}_incidents' != 'false'
        )
      `;

      const result = await pool.query(query);
      return result.rows;
    } catch (error) {
      console.error('Error getting safety notification recipients:', error);
      return [];
    }
  }

  /**
   * Send notifications to restricted group members
   */
  private async sendToRestrictedUsers(users: any[], subject: string, message: string, phoneMessage?: string): Promise<void> {
    for (const user of users) {
      try {
        // Check quiet hours
        if (await this.isInQuietHours(user.id)) {
          console.log(`Skipping notification for user ${user.id} during quiet hours`);
          continue;
        }

        if (user.email) {
          await this.sendEmail(user.email, subject, message);
        }
        if (user.phone && phoneMessage) {
          await this.sendSMS(user.phone, phoneMessage);
        }
      } catch (error) {
        console.error(`Error sending notification to restricted user ${user.id}:`, error);
      }
    }
  }

  /**
   * Send notifications to users based on their individual preferences
   */
  private async sendToUsersWithPreferences(
    users: any[],
    subject: string,
    message: string,
    severity: 'warning' | 'critical',
    phoneMessage?: string
  ): Promise<void> {
    for (const user of users) {
      try {
        // Check quiet hours
        if (await this.isInQuietHours(user.id)) {
          console.log(`Skipping notification for user ${user.id} during quiet hours`);
          continue;
        }

        const settings = user.safety_notification_settings || {};

        // Check notification methods
        const methods = settings.notification_methods || ['email'];

        if (methods.includes('email') && user.email) {
          await this.sendEmail(user.email, subject, message);
        }

        if (methods.includes('sms') && user.phone && phoneMessage && severity === 'critical') {
          await this.sendSMS(user.phone, phoneMessage);
        }
      } catch (error) {
        console.error(`Error sending notification to user ${user.id}:`, error);
      }
    }
  }

  /**
   * Check if current time is within user's quiet hours
   */
  private async isInQuietHours(userId: number): Promise<boolean> {
    try {
      const query = `
        SELECT safety_notification_settings->'quiet_hours' as quiet_hours
        FROM user_preferences
        WHERE user_id = $1
      `;

      const result = await pool.query(query, [userId]);
      if (result.rows.length === 0 || !result.rows[0].quiet_hours) {
        return false;
      }

      const quietHours = result.rows[0].quiet_hours;
      const now = new Date();
      const currentTime = now.getHours() * 100 + now.getMinutes();

      const startTime = this.timeToMinutes(quietHours.start || '22:00');
      const endTime = this.timeToMinutes(quietHours.end || '06:00');

      if (startTime < endTime) {
        // Same day quiet hours (e.g., 22:00 to 06:00)
        return currentTime >= startTime && currentTime <= endTime;
      } else {
        // Overnight quiet hours (e.g., 22:00 to 06:00 next day)
        return currentTime >= startTime || currentTime <= endTime;
      }
    } catch (error) {
      console.error('Error checking quiet hours:', error);
      return false;
    }
  }

  /**
   * Convert time string (HH:MM) to minutes since midnight
   */
  private timeToMinutes(timeStr: string): number {
    const [hours, minutes] = timeStr.split(':').map(Number);
    return hours * 60 + minutes;
  }

  /**
   * Public method to send emergency contact notifications
   */
  async sendEmergencyNotification(subject: string, message: string, phoneMessage?: string): Promise<void> {
    try {
      // Get emergency contacts
      const emergencyContacts = await this.getEmergencyContacts();

      for (const contact of emergencyContacts) {
        if (contact.notification_methods.includes('email')) {
          await this.sendEmail(contact.email, subject, message);
        }
        if (contact.notification_methods.includes('sms') && contact.phone && phoneMessage) {
          await this.sendSMS(contact.phone, phoneMessage);
        }
      }
    } catch (error) {
      console.error('Error sending emergency notification:', error);
    }
  }

  /**
   * Get emergency contacts (public method)
   */
  async getEmergencyContacts() {
    const query = `SELECT * FROM emergency_contacts ORDER BY priority, name`;
    const result = await pool.query(query);
    return result.rows;
  }
}

export const notificationService = new NotificationService();
