// db.ts - UPDATED (CORRECT)
import 'dotenv/config'
import { Pool } from 'pg'; // ← Standard PostgreSQL client
import { drizzle } from 'drizzle-orm/node-postgres'; // ← Drizzle for PostgreSQL
import * as schema from "@shared/schema";

if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL must be set. Did you forget to provision a database?",
  );
}

console.log(`[DB] Connecting to Azure PostgreSQL...`);
console.log(`[DB] Environment: ${process.env.NODE_ENV || 'development'}`);

// Azure PostgreSQL requires SSL in production
const sslConfig = process.env.NODE_ENV === 'production' 
  ? { 
      rejectUnauthorized: false // Required for Azure PostgreSQL
    } 
  : false;

export const pool = new Pool({ 
  connectionString: process.env.DATABASE_URL,
  ssl: sslConfig,
  connectionTimeoutMillis: 10000,
  idleTimeoutMillis: 30000,
});

// Database connection error handling
pool.on('error', (err: Error) => {
  console.error('Unexpected database error:', err);
});

// Test connection on startup
async function testConnection() {
  let client;
  try {
    client = await pool.connect();
    const result = await client.query('SELECT NOW() as current_time');
    console.log('✅ Azure PostgreSQL connected successfully');
    console.log(`✅ Database time: ${result.rows[0].current_time}`);
  } catch (error) {
    console.error('❌ Azure PostgreSQL connection failed:', error);
    throw error;
  } finally {
    if (client) client.release();
  }
}

testConnection().catch(console.error);

export const db = drizzle(pool, { schema });