// scripts/connect-test.js
import pg from "pg";

const { Client } = pg;

const client = new Client({
  host: "islamophobia-tracker-incidents.postgres.database.azure.com",
  user: "shar27",
  password: "Le0nard012",   // same password you set/reset
  database: "incidentdb",   // or "postgres" if you didn’t create incidentdb
  port: 5432,
  ssl: { rejectUnauthorized: false },
});

async function main() {
  try {
    await client.connect();
    const res = await client.query("SELECT NOW()");
    console.log("✅ Connected, server time:", res.rows[0].now);
  } catch (err) {
    console.error("❌ Connection error:", err);
  } finally {
    await client.end();
  }
}

main();
