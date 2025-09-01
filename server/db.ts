import 'dotenv/config'
import { Pool, neonConfig } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-serverless';
import ws from "ws";
import * as schema from "@shared/schema";

neonConfig.webSocketConstructor = ws;

if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL must be set. Did you forget to provision a database?",
  );
}

console.log(`[DB] Connecting to database... ${process.env.DATABASE_URL ? 'URL present' : 'URL missing'}`);
console.log(`[DB] Environment: ${process.env.NODE_ENV || 'development'}`);

export const pool = new Pool({ 
  connectionString: process.env.DATABASE_URL,
  ssl: false
});
export const db = drizzle({ client: pool, schema });