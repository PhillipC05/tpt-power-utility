import { EventEmitter } from 'events';

export interface ConnectorConfig {
  id: number;
  name: string;
  type: string;
  config: Record<string, any>;
  assetId?: number;
  enabled: boolean;
}

export interface DataPoint {
  timestamp: Date;
  assetId?: number;
  data: Record<string, any>;
  metadata?: Record<string, any>;
}

export interface ConnectorStatus {
  status: 'active' | 'inactive' | 'error' | 'connecting';
  lastConnected?: Date;
  lastError?: string;
  message?: string;
}

export abstract class BaseConnector extends EventEmitter {
  protected config: ConnectorConfig;
  protected status: ConnectorStatus = { status: 'inactive' };
  protected isRunning = false;

  constructor(config: ConnectorConfig) {
    super();
    this.config = config;
    this.setMaxListeners(50); // Allow more listeners for data events
  }

  // Abstract methods that must be implemented by concrete connectors
  abstract connect(): Promise<void>;
  abstract disconnect(): Promise<void>;
  abstract getStatus(): ConnectorStatus;
  abstract validateConfig(): boolean;

  // Optional methods with default implementations
  async start(): Promise<void> {
    if (this.isRunning) {
      throw new Error('Connector is already running');
    }

    try {
      this.status = { status: 'connecting' };
      await this.connect();
      this.status = { status: 'active', lastConnected: new Date() };
      this.isRunning = true;
      this.emit('started', this.config.id);
    } catch (error) {
      this.status = {
        status: 'error',
        lastError: error instanceof Error ? error.message : 'Unknown error'
      };
      this.emit('error', error);
      throw error;
    }
  }

  async stop(): Promise<void> {
    if (!this.isRunning) {
      return;
    }

    try {
      await this.disconnect();
      this.status = { status: 'inactive' };
      this.isRunning = false;
      this.emit('stopped', this.config.id);
    } catch (error) {
      this.emit('error', error);
      throw error;
    }
  }

  async restart(): Promise<void> {
    await this.stop();
    await this.start();
  }

  getConfig(): ConnectorConfig {
    return this.config;
  }

  updateConfig(newConfig: Partial<ConnectorConfig>): void {
    this.config = { ...this.config, ...newConfig };
    this.emit('config-updated', this.config);
  }

  isEnabled(): boolean {
    return this.config.enabled;
  }

  // Protected methods for subclasses
  protected emitData(data: DataPoint): void {
    this.emit('data', data);
  }

  protected emitError(error: Error): void {
    this.status = {
      status: 'error',
      lastError: error.message
    };
    this.emit('error', error);
  }

  protected updateStatus(status: Partial<ConnectorStatus>): void {
    this.status = { ...this.status, ...status };
    this.emit('status-changed', this.status);
  }

  // Utility method for logging
  protected log(level: 'debug' | 'info' | 'warn' | 'error', message: string, data?: any): void {
    this.emit('log', {
      level,
      message,
      data,
      timestamp: new Date(),
      connectorId: this.config.id
    });
  }
}
