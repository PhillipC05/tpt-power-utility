import { RESTConnector } from './RESTConnector';
import { MQTTConnector } from './MQTTConnector';
import { ModbusConnector } from './ModbusConnector';
import { OPCUAConnector } from './OPCUAConnector';
import { DatabaseConnector } from './DatabaseConnector';

export const connectorRegistry = {
  'rest-api': RESTConnector,
  'mqtt-broker': MQTTConnector,
  'modbus-tcp': ModbusConnector,
  'opc-ua': OPCUAConnector,
  'database-sql': DatabaseConnector
};

export { RESTConnector, MQTTConnector, ModbusConnector, OPCUAConnector, DatabaseConnector };
