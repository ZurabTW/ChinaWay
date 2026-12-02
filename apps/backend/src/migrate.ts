import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { Database } from './database';

async function main() {
  const db = new Database();
  try {
    const directory = join(__dirname, '..', 'migrations');
    const migrations = (await readdir(directory)).filter((file) => file.endsWith('.sql')).sort();
    await db.transaction(async (client) => {
      await client.query('SELECT pg_advisory_xact_lock(841172601)');
      await client.query('CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY)');
      const applied = new Set((await client.query<{ name: string }>('SELECT name FROM schema_migrations')).rows.map(({ name }) => name));
      for (const name of migrations) {
        if (applied.has(name)) continue;
        await client.query(await readFile(join(directory, name), 'utf8'));
        await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [name]);
        console.log(`Applied ${name}`);
      }
    });
  } finally {
    await db.end();
  }
}

main().catch((error) => { console.error(error.message); process.exitCode = 1; });
