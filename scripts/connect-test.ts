import 'dotenv/config';
import { Client } from 'pg';

async function main() {
  const client = new Client({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: true },
  });
  await client.connect();
  const r = await client.query('select now() as now');
  console.log('✅ Connected, server time:', r.rows[0].now);
  await client.end();
}
main().catch((e) => {
  console.error('❌ DB connect failed:', e);
  process.exit(1);
});
