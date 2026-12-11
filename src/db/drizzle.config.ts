import * as dotenv from 'dotenv';
import { defineConfig } from 'drizzle-kit';

dotenv.config();

const databaseUrl = process.env['DATABASE_URL'];
const host = process.env['SQL_HOST'];
const database = process.env['SQL_DB_NAME'];
const user = process.env['SQL_ADMIN_USER'] || process.env['SQL_USER'];
const password = process.env['SQL_ADMIN_PASSWORD'] || process.env['SQL_PASSWORD'];

if (!databaseUrl && (!host || !database || !user || !password)) {
  throw new Error(
    'Set DATABASE_URL or SQL_HOST, SQL_DB_NAME, SQL_USER, and SQL_PASSWORD before running Drizzle migrations.',
  );
}

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  schemaFilter: ['public'],
  dbCredentials: databaseUrl
    ? { url: databaseUrl }
    : {
        host: host!,
        user: user!,
        password: password!,
        database: database!,
        ssl: process.env['SQL_SSL'] === 'true',
      },
  verbose: true,
});
