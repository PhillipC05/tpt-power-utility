import * as mqtt from 'mqtt';
import { BaseConnector, ConnectorConfig, DataPoint } from './BaseConnector';

interface MQTTConfig {
  brokerUrl: string;
  topics: Array<{
    topic: string;
    qos?: 0 | 1 | 2;
  }>;
  auth?: {
    username?: string;
    password?: string;
  };
  options?: {
    clientId?: string;
    keepalive?: number;
    reconnectPeriod?: number;
    connectTimeout?: number;
    clean?: boolean;
  };
}

export class MQTTConnector extends BaseConnector {
  private client: mqtt.MqttClient | null = null;
  private mqttConfig: MQTTConfig;

  constructor(config: ConnectorConfig) {
    super(config);
    this.mqttConfig = config.config as MQTTConfig;
  }

  async connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      try {
        const options: mqtt.IClientOptions = {
          host: this.mqttConfig.brokerUrl,
          ...this.mqttConfig.options
        };

        if (this.mqttConfig.auth) {
          options.username = this.mqttConfig.auth.username;
          options.password = this.mqttConfig.auth.password;
        }

        this.client = mqtt.connect(options);

        this.client.on('connect', () => {
          this.log('info', 'MQTT connector connected successfully');
          resolve();
        });

        this.client.on('error', (error: Error) => {
          this.log('error', 'MQTT connection error', { error: error.message });
          reject(error);
        });

        this.client.on('message', (topic: string, message: Buffer) => {
          this.handleMessage(topic, message);
        });

      } catch (error: any) {
        this.log('error', 'Failed to create MQTT connection', { error: error instanceof Error ? error.message : error });
        reject(error);
      }
    });
  }

  async disconnect(): Promise<void> {
    return new Promise((resolve) => {
      if (this.client) {
        this.client.end(false, {}, () => {
          this.client = null;
          this.log('info', 'MQTT connector disconnected');
          resolve();
        });
      } else {
        resolve();
      }
    });
  }

  getStatus() {
    return this.status;
  }

  validateConfig(): boolean {
    if (!this.mqttConfig.brokerUrl) {
      throw new Error('Broker URL is required for MQTT connector');
    }

    if (!this.mqttConfig.topics || !Array.isArray(this.mqttConfig.topics)) {
      throw new Error('Topics array is required for MQTT connector');
    }

    // Validate each topic
    for (const topicConfig of this.mqttConfig.topics) {
      if (!topicConfig.topic) {
        throw new Error('Each topic must have a topic string');
      }
    }

    return true;
  }

  async start(): Promise<void> {
    await super.start();

    if (!this.client) {
      throw new Error('MQTT client not connected');
    }

    // Subscribe to all configured topics
    const topics = this.mqttConfig.topics.map(t => t.topic);
    const qos = this.mqttConfig.topics.map(t => t.qos || 0);

    this.client.subscribe(topics, { qos: qos as any }, (error, granted) => {
      if (error) {
        this.log('error', 'Failed to subscribe to MQTT topics', { error: error.message });
        this.emitError(error);
      } else {
        this.log('info', `Subscribed to ${topics.length} MQTT topics`);
      }
    });
  }

  async stop(): Promise<void> {
    if (this.client) {
      // Unsubscribe from all topics
      const topics = this.mqttConfig.topics.map(t => t.topic);
      this.client.unsubscribe(topics);
    }

    await super.stop();
  }

  private handleMessage(topic: string, message: Buffer): void {
    try {
      const messageString = message.toString();
      let data: any;

      // Try to parse as JSON first
      try {
        data = JSON.parse(messageString);
      } catch {
        // If not JSON, treat as plain string
        data = { value: messageString };
      }

      const dataPoint: DataPoint = {
        timestamp: new Date(),
        assetId: this.config.assetId,
        data: {
          ...data,
          _mqtt_topic: topic
        },
        metadata: {
          topic,
          source: 'mqtt',
          qos: this.getTopicQos(topic)
        }
      };

      this.emitData(dataPoint);
      this.log('debug', `Received MQTT message on topic: ${topic}`);

    } catch (error: any) {
      this.log('error', 'Failed to process MQTT message', { topic, error: error instanceof Error ? error.message : error });
    }
  }

  private getTopicQos(topic: string): number {
    const topicConfig = this.mqttConfig.topics.find(t => t.topic === topic);
    return topicConfig?.qos || 0;
  }

  // Optional: Publish method for sending data to MQTT topics
  async publish(topic: string, message: any, options?: { qos?: 0 | 1 | 2; retain?: boolean }): Promise<void> {
    return new Promise((resolve, reject) => {
      if (!this.client) {
        reject(new Error('MQTT client not connected'));
        return;
      }

      const messageString = typeof message === 'string' ? message : JSON.stringify(message);

      this.client.publish(topic, messageString, options || {}, (error) => {
        if (error) {
          this.log('error', 'Failed to publish MQTT message', { topic, error: error.message });
          reject(error);
        } else {
          this.log('debug', `Published MQTT message to topic: ${topic}`);
          resolve();
        }
      });
    });
  }
}
