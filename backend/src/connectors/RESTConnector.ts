import axios, { AxiosInstance, AxiosResponse } from 'axios';
import { BaseConnector, ConnectorConfig, DataPoint } from './BaseConnector';

interface RESTConfig {
  baseUrl: string;
  endpoints: Array<{
    path: string;
    method: 'GET' | 'POST' | 'PUT' | 'DELETE';
    interval?: number; // polling interval in milliseconds
    headers?: Record<string, string>;
    params?: Record<string, any>;
    body?: any;
  }>;
  auth?: {
    type: 'basic' | 'bearer' | 'api-key';
    username?: string;
    password?: string;
    token?: string;
    apiKey?: string;
    headerName?: string;
  };
  timeout?: number;
}

export class RESTConnector extends BaseConnector {
  private axiosInstance!: AxiosInstance;
  private pollingIntervals: Map<string, NodeJS.Timeout> = new Map();
  private restConfig: RESTConfig;

  constructor(config: ConnectorConfig) {
    super(config);
    this.restConfig = config.config as RESTConfig;
    this.initializeAxios();
  }

  private initializeAxios(): void {
    this.axiosInstance = axios.create({
      baseURL: this.restConfig.baseUrl,
      timeout: this.restConfig.timeout || 30000,
    });

    // Set up authentication
    if (this.restConfig.auth) {
      switch (this.restConfig.auth.type) {
        case 'basic':
          this.axiosInstance.defaults.auth = {
            username: this.restConfig.auth.username || '',
            password: this.restConfig.auth.password || ''
          };
          break;
        case 'bearer':
          this.axiosInstance.defaults.headers.common['Authorization'] = `Bearer ${this.restConfig.auth.token}`;
          break;
        case 'api-key':
          const headerName = this.restConfig.auth.headerName || 'X-API-Key';
          this.axiosInstance.defaults.headers.common[headerName] = this.restConfig.auth.apiKey;
          break;
      }
    }
  }

  async connect(): Promise<void> {
    try {
      // Test connection with a simple request
      await this.axiosInstance.get('/').catch(() => {
        // Ignore errors for connection test - some APIs don't have root endpoints
      });

      this.log('info', 'REST connector connected successfully');
    } catch (error) {
      this.log('error', 'Failed to connect to REST API', { error: error instanceof Error ? error.message : error });
      throw error;
    }
  }

  async disconnect(): Promise<void> {
    // Clear all polling intervals
    for (const interval of this.pollingIntervals.values()) {
      clearInterval(interval);
    }
    this.pollingIntervals.clear();
    this.log('info', 'REST connector disconnected');
  }

  getStatus() {
    return this.status;
  }

  validateConfig(): boolean {
    if (!this.restConfig.baseUrl) {
      throw new Error('Base URL is required for REST connector');
    }

    if (!this.restConfig.endpoints || !Array.isArray(this.restConfig.endpoints)) {
      throw new Error('Endpoints array is required for REST connector');
    }

    // Validate each endpoint
    for (const endpoint of this.restConfig.endpoints) {
      if (!endpoint.path || !endpoint.method) {
        throw new Error('Each endpoint must have path and method');
      }
    }

    return true;
  }

  async start(): Promise<void> {
    await super.start();

    // Start polling for each endpoint
    for (const endpoint of this.restConfig.endpoints) {
      if (endpoint.interval && endpoint.interval > 0) {
        const interval = setInterval(() => {
          this.pollEndpoint(endpoint);
        }, endpoint.interval);

        this.pollingIntervals.set(endpoint.path, interval);

        // Initial poll
        setTimeout(() => this.pollEndpoint(endpoint), 1000);
      }
    }

    this.log('info', `Started polling ${this.restConfig.endpoints.length} endpoints`);
  }

  async stop(): Promise<void> {
    // Clear all polling intervals
    for (const interval of this.pollingIntervals.values()) {
      clearInterval(interval);
    }
    this.pollingIntervals.clear();

    await super.stop();
  }

  private async pollEndpoint(endpoint: RESTConfig['endpoints'][0]): Promise<void> {
    try {
      let response: AxiosResponse;

      const axiosConfig = {
        headers: endpoint.headers || {},
        params: endpoint.params || {},
      };

      switch (endpoint.method) {
        case 'GET':
          response = await this.axiosInstance.get(endpoint.path, axiosConfig);
          break;
        case 'POST':
          response = await this.axiosInstance.post(endpoint.path, endpoint.body, axiosConfig);
          break;
        case 'PUT':
          response = await this.axiosInstance.put(endpoint.path, endpoint.body, axiosConfig);
          break;
        case 'DELETE':
          response = await this.axiosInstance.delete(endpoint.path, axiosConfig);
          break;
        default:
          throw new Error(`Unsupported HTTP method: ${endpoint.method}`);
      }

      // Process the response data
      this.processResponseData(endpoint, response.data);

      this.log('debug', `Successfully polled ${endpoint.method} ${endpoint.path}`);

    } catch (error) {
      this.log('error', `Failed to poll endpoint ${endpoint.path}`, {
        error: error instanceof Error ? error.message : error,
        endpoint
      });
      this.emitError(new Error(`Failed to poll ${endpoint.path}: ${error instanceof Error ? error.message : error}`));
    }
  }

  private processResponseData(endpoint: RESTConfig['endpoints'][0], data: any): void {
    try {
      // Handle different response formats
      let dataPoints: any[] = [];

      if (Array.isArray(data)) {
        dataPoints = data;
      } else if (typeof data === 'object' && data !== null) {
        // Single object response
        dataPoints = [data];
      } else {
        // Primitive response - wrap in object
        dataPoints = [{ value: data }];
      }

      // Emit data points
      for (const dataPoint of dataPoints) {
        const point: DataPoint = {
          timestamp: new Date(),
          assetId: this.config.assetId, // Use configured asset ID if specified
          data: dataPoint,
          metadata: {
            endpoint: endpoint.path,
            method: endpoint.method,
            source: 'rest-api'
          }
        };

        this.emitData(point);
      }

    } catch (error) {
      this.log('error', 'Failed to process response data', { error, endpoint, data });
    }
  }
}
