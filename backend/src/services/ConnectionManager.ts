import { EventEmitter } from 'events';
import pool from '../config/database';
import { BaseConnector, ConnectorConfig, DataPoint } from '../connectors/BaseConnector';
import { dataMapper } from '../connectors/DataMapper';
import { connectorRegistry } from '../connectors';
import { emitMonitoringData } from '../socket';

interface ConnectorType {
  id: number;
  name: string;
  displayName: string;
  description: string;
  protocol: string;
  category: string;
  configSchema: any;
}

export class ConnectionManager extends EventEmitter {
  private connectors: Map<number, BaseConnector> = new Map();
  private connectorTypes: Map<string, ConnectorType> = new Map();
  private isInitialized = false;

  constructor() {
    super();
    this.setMaxListeners(100);
  }

  async initialize(): Promise<void> {
    if (this.isInitialized) {
      return;
    }

    try {
      // Load connector types
      await this.loadConnectorTypes();

      // Load existing connectors
      await this.loadConnectors();

      this.isInitialized = true;
      console.log(`ConnectionManager initialized with ${this.connectors.size} connectors`);
    } catch (error) {
      console.error('Failed to initialize ConnectionManager:', error);
      throw error;
    }
  }

  private async loadConnectorTypes(): Promise<void> {
    try {
      const result = await pool.query('SELECT * FROM connector_types');
      for (const type of result.rows) {
        this.connectorTypes.set(type.name, type);
      }
      console.log(`Loaded ${this.connectorTypes.size} connector types`);
    } catch (error) {
      console.error('Failed to load connector types:', error);
      throw error;
    }
  }

  private async loadConnectors(): Promise<void> {
    try {
      const result = await pool.query(`
        SELECT c.*, ct.name as type_name, ct.protocol
        FROM connectors c
        JOIN connector_types ct ON c.type_id = ct.id
        WHERE c.enabled = true
      `);

      for (const connectorData of result.rows) {
        try {
          const connector = await this.createConnectorInstance(connectorData);
          this.connectors.set(connectorData.id, connector);

          // Load data mappings for this connector
          await dataMapper.loadMappings(connectorData.id);

          // Auto-start enabled connectors
          if (connector.isEnabled()) {
            setTimeout(() => this.startConnector(connectorData.id), 1000);
          }
        } catch (error) {
          console.error(`Failed to create connector ${connectorData.id}:`, error);
          await this.updateConnectorStatus(connectorData.id, 'error', error instanceof Error ? error.message : 'Unknown error');
        }
      }
    } catch (error) {
      console.error('Failed to load connectors:', error);
      throw error;
    }
  }

  private createConnectorInstance(connectorData: any): BaseConnector {
    const config: ConnectorConfig = {
      id: connectorData.id,
      name: connectorData.name,
      type: connectorData.type_name,
      config: connectorData.config,
      assetId: connectorData.asset_id,
      enabled: connectorData.enabled
    };

    // Get the connector class from the registry
    const ConnectorClass = connectorRegistry[connectorData.type_name as keyof typeof connectorRegistry];

    if (!ConnectorClass) {
      throw new Error(`Connector class not found for type: ${connectorData.type_name}`);
    }

    const connector = new ConnectorClass(config);

    // Set up event handlers
    connector.on('data', (data: DataPoint) => this.handleConnectorData(connectorData.id, data));
    connector.on('error', (error: Error) => this.handleConnectorError(connectorData.id, error));
    connector.on('status-changed', (status: any) => this.handleConnectorStatusChange(connectorData.id, status));
    connector.on('log', (logData: any) => this.handleConnectorLog(logData));

    return connector;
  }

  async createConnector(
    name: string,
    typeId: number,
    config: Record<string, any>,
    assetId?: number,
    createdBy?: number
  ): Promise<number> {
    try {
      const result = await pool.query(
        `INSERT INTO connectors (name, type_id, config, asset_id, created_by)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id`,
        [name, typeId, config, assetId, createdBy]
      );

      const connectorId = result.rows[0].id;

      // Create connector instance
      const typeResult = await pool.query('SELECT * FROM connector_types WHERE id = $1', [typeId]);
      const connectorData = {
        id: connectorId,
        name,
        type_name: typeResult.rows[0].name,
        protocol: typeResult.rows[0].protocol,
        config,
        asset_id: assetId,
        enabled: true
      };

      const connector = await this.createConnectorInstance(connectorData);
      this.connectors.set(connectorId, connector);

      // Load data mappings
      await dataMapper.loadMappings(connectorId);

      // Auto-start if enabled
      if (connector.isEnabled()) {
        setTimeout(() => this.startConnector(connectorId), 100);
      }

      this.emit('connector-created', connectorId);
      return connectorId;
    } catch (error) {
      console.error('Failed to create connector:', error);
      throw error;
    }
  }

  async deleteConnector(connectorId: number): Promise<void> {
    try {
      const connector = this.connectors.get(connectorId);
      if (connector) {
        await connector.stop();
        this.connectors.delete(connectorId);
      }

      await pool.query('DELETE FROM connectors WHERE id = $1', [connectorId]);
      this.emit('connector-deleted', connectorId);
    } catch (error) {
      console.error(`Failed to delete connector ${connectorId}:`, error);
      throw error;
    }
  }

  async startConnector(connectorId: number): Promise<void> {
    const connector = this.connectors.get(connectorId);
    if (!connector) {
      throw new Error(`Connector ${connectorId} not found`);
    }

    try {
      await connector.start();
      console.log(`Connector ${connectorId} started successfully`);
    } catch (error) {
      console.error(`Failed to start connector ${connectorId}:`, error);
      await this.updateConnectorStatus(connectorId, 'error', error instanceof Error ? error.message : 'Unknown error');
      throw error;
    }
  }

  async stopConnector(connectorId: number): Promise<void> {
    const connector = this.connectors.get(connectorId);
    if (!connector) {
      throw new Error(`Connector ${connectorId} not found`);
    }

    try {
      await connector.stop();
      console.log(`Connector ${connectorId} stopped successfully`);
    } catch (error) {
      console.error(`Failed to stop connector ${connectorId}:`, error);
      throw error;
    }
  }

  async restartConnector(connectorId: number): Promise<void> {
    const connector = this.connectors.get(connectorId);
    if (!connector) {
      throw new Error(`Connector ${connectorId} not found`);
    }

    try {
      await connector.restart();
      console.log(`Connector ${connectorId} restarted successfully`);
    } catch (error) {
      console.error(`Failed to restart connector ${connectorId}:`, error);
      throw error;
    }
  }

  getConnector(connectorId: number): BaseConnector | undefined {
    return this.connectors.get(connectorId);
  }

  getAllConnectors(): BaseConnector[] {
    return Array.from(this.connectors.values());
  }

  getConnectorTypes(): ConnectorType[] {
    return Array.from(this.connectorTypes.values());
  }

  private async handleConnectorData(connectorId: number, data: DataPoint): Promise<void> {
    try {
      // Transform data using mappings
      const transformedData = dataMapper.transformData(connectorId, data.data);

      // Create monitoring data entry
      const monitoringData = {
        asset_id: data.assetId,
        voltage: transformedData.voltage,
        current: transformedData.current,
        power: transformedData.power,
        temperature: transformedData.temperature,
        status: transformedData.status || 'normal',
        alerts: transformedData.alerts
      };

      // Save to database
      const result = await pool.query(
        `INSERT INTO monitoring_data (asset_id, voltage, current, power, temperature, status, alerts)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING *`,
        [
          monitoringData.asset_id,
          monitoringData.voltage,
          monitoringData.current,
          monitoringData.power,
          monitoringData.temperature,
          monitoringData.status,
          monitoringData.alerts
        ]
      );

      // Emit real-time updates
      const io = (global as any).io;
      if (io) {
        emitMonitoringData(io, String(data.assetId || 0), result.rows[0]);
      }

      this.emit('data-processed', { connectorId, originalData: data, transformedData, savedData: result.rows[0] });
    } catch (error) {
      console.error(`Failed to process data from connector ${connectorId}:`, error);
      this.emit('data-error', { connectorId, data, error });
    }
  }

  private async handleConnectorError(connectorId: number, error: Error): Promise<void> {
    console.error(`Connector ${connectorId} error:`, error);
    await this.updateConnectorStatus(connectorId, 'error', error.message);
    this.emit('connector-error', { connectorId, error });
  }

  private async handleConnectorStatusChange(connectorId: number, status: any): Promise<void> {
    await this.updateConnectorStatus(connectorId, status.status, status.lastError, status.lastConnected);
    this.emit('connector-status-changed', { connectorId, status });
  }

  private async handleConnectorLog(logData: any): Promise<void> {
    try {
      await pool.query(
        `INSERT INTO connector_logs (connector_id, level, message, data)
         VALUES ($1, $2, $3, $4)`,
        [logData.connectorId, logData.level, logData.message, logData.data]
      );
    } catch (error) {
      console.error('Failed to save connector log:', error);
    }
  }

  private async updateConnectorStatus(
    connectorId: number,
    status: string,
    lastError?: string,
    lastConnected?: Date
  ): Promise<void> {
    try {
      await pool.query(
        `UPDATE connectors
         SET status = $1, last_error = $2, last_connected = $3, updated_at = CURRENT_TIMESTAMP
         WHERE id = $4`,
        [status, lastError, lastConnected, connectorId]
      );
    } catch (error) {
      console.error(`Failed to update connector status for ${connectorId}:`, error);
    }
  }

  async shutdown(): Promise<void> {
    console.log('Shutting down ConnectionManager...');

    const shutdownPromises = Array.from(this.connectors.values()).map(async (connector) => {
      try {
        await connector.stop();
      } catch (error) {
        console.error(`Error stopping connector ${connector.getConfig().id}:`, error);
      }
    });

    await Promise.all(shutdownPromises);
    this.connectors.clear();
    this.isInitialized = false;
    console.log('ConnectionManager shutdown complete');
  }
}

export const connectionManager = new ConnectionManager();
