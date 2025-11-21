import { Request, Response, NextFunction } from 'express';
import { auditService } from '../services/auditService';

interface AuthRequest extends Request {
  user?: any;
}

export const auditLog = (action: string, resourceType: string) => {
  return async (req: AuthRequest, res: Response, next: NextFunction) => {
    const originalSend = res.send;
    let responseData: any = null;

    // Override res.send to capture response data
    res.send = function(data: any) {
      responseData = data;
      return originalSend.call(this, data);
    };

    // Log after response is sent
    res.on('finish', async () => {
      try {
        if (req.user && res.statusCode >= 200 && res.statusCode < 300) {
          const resourceId = req.params.id ? parseInt(req.params.id) : undefined;

          let details: any = {
            method: req.method,
            url: req.url,
            statusCode: res.statusCode
          };

          // Add request body for certain actions (excluding sensitive data)
          if (['POST', 'PUT', 'PATCH'].includes(req.method) &&
              !req.url.includes('/auth/') &&
              !req.url.includes('/login')) {
            details.requestBody = req.body;
          }

          // Add response data for successful operations
          if (responseData && typeof responseData === 'string') {
            try {
              const parsed = JSON.parse(responseData);
              if (parsed && typeof parsed === 'object') {
                details.responseData = parsed;
              }
            } catch (e) {
              // Ignore parsing errors
            }
          }

          await auditService.logActivity({
            user_id: req.user.id,
            action,
            resource_type: resourceType,
            resource_id: resourceId,
            details,
            ip_address: req.ip || req.connection.remoteAddress,
            user_agent: req.get('User-Agent')
          });
        }
      } catch (error) {
        console.error('Audit logging failed:', error);
      }
    });

    next();
  };
};

// Predefined audit middleware for common actions
export const auditAssetActions = auditLog('ASSET_MODIFIED', 'asset');
export const auditMonitoringActions = auditLog('MONITORING_DATA_ADDED', 'monitoring');
export const auditMaintenanceActions = auditLog('MAINTENANCE_MODIFIED', 'maintenance');
export const auditAlertActions = auditLog('ALERT_MODIFIED', 'alert');
export const auditUserActions = auditLog('USER_ACTION', 'user');
