import pool from '../config/database';
import { Parser } from 'expr-eval';

export interface MappingRule {
  id: number;
  connectorId: number;
  externalField: string;
  internalField: string;
  dataType: 'string' | 'number' | 'boolean' | 'json' | 'date';
  transformation?: {
    scale?: number;
    offset?: number;
    unit?: string;
    formula?: string;
    defaultValue?: any;
  };
}

export class DataMapper {
  private mappings: Map<number, MappingRule[]> = new Map();

  async loadMappings(connectorId: number): Promise<void> {
    try {
      const result = await pool.query(
        'SELECT * FROM data_mappings WHERE connector_id = $1 ORDER BY external_field',
        [connectorId]
      );

      this.mappings.set(connectorId, result.rows);
    } catch (error) {
      console.error(`Failed to load mappings for connector ${connectorId}:`, error);
      throw error;
    }
  }

  async saveMapping(mapping: Omit<MappingRule, 'id'>): Promise<number> {
    try {
      const result = await pool.query(
        `INSERT INTO data_mappings (connector_id, external_field, internal_field, data_type, transformation)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id`,
        [
          mapping.connectorId,
          mapping.externalField,
          mapping.internalField,
          mapping.dataType,
          mapping.transformation || null
        ]
      );

      const newMapping: MappingRule = { ...mapping, id: result.rows[0].id };
      const existingMappings = this.mappings.get(mapping.connectorId) || [];
      existingMappings.push(newMapping);
      this.mappings.set(mapping.connectorId, existingMappings);

      return newMapping.id;
    } catch (error) {
      console.error('Failed to save mapping:', error);
      throw error;
    }
  }

  async updateMapping(id: number, updates: Partial<MappingRule>): Promise<void> {
    try {
      const result = await pool.query(
        `UPDATE data_mappings
         SET external_field = $1, internal_field = $2, data_type = $3, transformation = $4
         WHERE id = $5`,
        [
          updates.externalField,
          updates.internalField,
          updates.dataType,
          updates.transformation,
          id
        ]
      );

      if (result.rowCount === 0) {
        throw new Error(`Mapping with id ${id} not found`);
      }

      // Update in-memory cache
      for (const [connectorId, mappings] of this.mappings) {
        const index = mappings.findIndex(m => m.id === id);
        if (index !== -1) {
          mappings[index] = { ...mappings[index], ...updates };
          break;
        }
      }
    } catch (error) {
      console.error(`Failed to update mapping ${id}:`, error);
      throw error;
    }
  }

  async deleteMapping(id: number): Promise<void> {
    try {
      const result = await pool.query('DELETE FROM data_mappings WHERE id = $1', [id]);

      if (result.rowCount === 0) {
        throw new Error(`Mapping with id ${id} not found`);
      }

      // Remove from in-memory cache
      for (const [connectorId, mappings] of this.mappings) {
        const filteredMappings = mappings.filter(m => m.id !== id);
        if (filteredMappings.length !== mappings.length) {
          this.mappings.set(connectorId, filteredMappings);
          break;
        }
      }
    } catch (error) {
      console.error(`Failed to delete mapping ${id}:`, error);
      throw error;
    }
  }

  transformData(connectorId: number, externalData: Record<string, any>): Record<string, any> {
    const mappings = this.mappings.get(connectorId);
    if (!mappings || mappings.length === 0) {
      return externalData; // Return as-is if no mappings defined
    }

    const transformedData: Record<string, any> = {};

    for (const mapping of mappings) {
      const externalValue = this.getNestedValue(externalData, mapping.externalField);

      if (externalValue !== undefined) {
        const transformedValue = this.applyTransformation(externalValue, mapping);
        this.setNestedValue(transformedData, mapping.internalField, transformedValue);
      }
    }

    return transformedData;
  }

  private getNestedValue(obj: any, path: string): any {
    return path.split('.').reduce((current, key) => current?.[key], obj);
  }

  private setNestedValue(obj: any, path: string, value: any): void {
    const keys = path.split('.');
    const lastKey = keys.pop()!;
    const target = keys.reduce((current, key) => {
      if (!(key in current)) current[key] = {};
      return current[key];
    }, obj);
    target[lastKey] = value;
  }

  private applyTransformation(value: any, mapping: MappingRule): any {
    if (!mapping.transformation) {
      return this.convertDataType(value, mapping.dataType);
    }

    let transformedValue = value;

    // Apply scaling and offset
    if (typeof transformedValue === 'number') {
      if (mapping.transformation.scale) {
        transformedValue *= mapping.transformation.scale;
      }
      if (mapping.transformation.offset) {
        transformedValue += mapping.transformation.offset;
      }
    }

    // Apply formula using safe expression parser
    if (mapping.transformation.formula) {
      try {
        // Validate formula before parsing (basic check for dangerous patterns)
        const formula = mapping.transformation.formula.trim();
        if (!this.isValidFormula(formula)) {
          throw new Error(`Invalid formula: ${formula}`);
        }

        // Parse and evaluate formula with x as the variable
        const parser = new Parser();
        const expression = parser.parse(formula);
        transformedValue = expression.evaluate({ x: transformedValue });
      } catch (error) {
        console.warn(`Failed to apply formula ${mapping.transformation.formula}:`, error);
        // Keep original value if formula fails
      }
    }

    // Convert data type
    transformedValue = this.convertDataType(transformedValue, mapping.dataType);

    return transformedValue;
  }

  private convertDataType(value: any, dataType: string): any {
    if (value === null || value === undefined) {
      return value;
    }

    switch (dataType) {
      case 'number':
        const num = parseFloat(value);
        return isNaN(num) ? 0 : num;

      case 'boolean':
        if (typeof value === 'boolean') return value;
        if (typeof value === 'string') {
          return value.toLowerCase() === 'true' || value === '1';
        }
        return Boolean(value);

      case 'date':
        if (value instanceof Date) return value;
        return new Date(value);

      case 'json':
        if (typeof value === 'object') return value;
        try {
          return JSON.parse(value);
        } catch {
          return value;
        }

      case 'string':
      default:
        return String(value);
    }
  }

  getMappings(connectorId: number): MappingRule[] {
    return this.mappings.get(connectorId) || [];
  }

  async getMappingsFromDB(connectorId: number): Promise<MappingRule[]> {
    const result = await pool.query(
      'SELECT * FROM data_mappings WHERE connector_id = $1 ORDER BY external_field',
      [connectorId]
    );
    return result.rows;
  }

  private isValidFormula(formula: string): boolean {
    // Basic validation to prevent dangerous patterns
    const dangerousPatterns = [
      /\b(eval|Function|require|process|global|window|document|__dirname|__filename)\b/i,
      /[<>]/, // HTML tags
      /javascript:/i, // JavaScript URLs
      /vbscript:/i, // VBScript URLs
      /on\w+\s*=/i, // Event handlers
      /;/, // Multiple statements
    ];

    // Check for dangerous patterns
    for (const pattern of dangerousPatterns) {
      if (pattern.test(formula)) {
        return false;
      }
    }

    // Allow only mathematical expressions with x variable and common functions
    const allowedPattern = /^[\s\w\d\.\+\-\*\/\(\)\^\%\s,x]+$/;
    if (!allowedPattern.test(formula)) {
      return false;
    }

    // Check for balanced parentheses
    let parenthesesCount = 0;
    for (const char of formula) {
      if (char === '(') parenthesesCount++;
      if (char === ')') parenthesesCount--;
      if (parenthesesCount < 0) return false;
    }
    return parenthesesCount === 0;
  }
}

export const dataMapper = new DataMapper();
