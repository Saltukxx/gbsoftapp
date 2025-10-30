import { Pool, PoolClient, QueryResult } from 'pg';
import { DATABASE_CONFIG } from './config-postgresql';

class PostgreSQLDatabase {
  private pool: Pool;

  constructor() {
    this.pool = new Pool(DATABASE_CONFIG);
    
    // Handle pool errors
    this.pool.on('error', (err) => {
      console.error('Unexpected error on idle client', err);
      process.exit(-1);
    });
  }

  async query(text: string, params?: any[]): Promise<QueryResult> {
    const client = await this.pool.connect();
    try {
      const result = await client.query(text, params);
      return result;
    } finally {
      client.release();
    }
  }

  async getClient(): Promise<PoolClient> {
    return await this.pool.connect();
  }

  // Wrapper methods to match SQLite interface
  async all(sql: string, params: any[] = []): Promise<any[]> {
    const result = await this.query(sql, params);
    return result.rows;
  }

  async get(sql: string, params: any[] = []): Promise<any> {
    const result = await this.query(sql, params);
    return result.rows[0] || null;
  }

  async run(sql: string, params: any[] = []): Promise<{ lastID: number; changes: number }> {
    const result = await this.query(sql, params);
    return {
      lastID: result.rows[0]?.id || 0,
      changes: result.rowCount || 0
    };
  }

  async serialize(callback: (db: any) => void): Promise<void> {
    const client = await this.getClient();
    try {
      await client.query('BEGIN');
      callback(this);
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async close(): Promise<void> {
    await this.pool.end();
  }

  // Get the raw pool for advanced operations
  getPool(): Pool {
    return this.pool;
  }
}

export default PostgreSQLDatabase;
