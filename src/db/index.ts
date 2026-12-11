import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  // eslint-disable-next-line no-var
  var _postgresPool: Pool | undefined;
}

export const createPool = () => {
  if (!global._postgresPool) {
    const connectionString = process.env['DATABASE_URL'];
    const host = process.env['SQL_HOST'];
    const user = process.env['SQL_USER'];
    const password = process.env['SQL_PASSWORD'];
    const database = process.env['SQL_DB_NAME'];

    if (!connectionString && (!host || !user || !password || !database)) {
      throw new Error(
        'Database is not configured. Set DATABASE_URL or SQL_HOST, SQL_USER, SQL_PASSWORD, and SQL_DB_NAME.',
      );
    }

    global._postgresPool = new Pool({
      ...(connectionString
        ? { connectionString }
        : { host, user, password, database }),
      max: Number(process.env['SQL_POOL_MAX'] || 5),
      connectionTimeoutMillis: 15000,
      idleTimeoutMillis: 30000,
      ...(process.env['SQL_SSL'] === 'true'
        ? { ssl: { rejectUnauthorized: false } }
        : {}),
    });

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

const pool = createPool();
export const db = drizzle(pool, { schema });
