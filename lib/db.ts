import { neon } from "@neondatabase/serverless";

/**
 * Thrown when no database connection string is configured. The API turns this
 * into a 503 with setup instructions instead of a generic 500.
 */
export class DatabaseNotConfiguredError extends Error {
  constructor() {
    super(
      "No database connection string found. Set DATABASE_URL (Neon sets this for you in Vercel) and restart.",
    );
    this.name = "DatabaseNotConfiguredError";
  }
}

function connectionString(): string | undefined {
  const candidates = [
    process.env.DATABASE_URL,
    process.env.POSTGRES_URL,
    process.env.NEON_DATABASE_URL,
    process.env.POSTGRES_PRISMA_URL,
  ];
  const url = candidates.find(
    (value) => typeof value === "string" && value.startsWith("postgres"),
  );
  if (url) return url;

  // Older Neon/Vercel integrations only inject the discrete PG* variables.
  if (process.env.PGHOST && process.env.PGUSER && process.env.PGDATABASE) {
    const user = encodeURIComponent(process.env.PGUSER);
    const password = encodeURIComponent(process.env.PGPASSWORD ?? "");
    const host = process.env.PGHOST;
    const database = encodeURIComponent(process.env.PGDATABASE);
    return `postgresql://${user}:${password}@${host}/${database}?sslmode=require`;
  }

  return undefined;
}

let client: ReturnType<typeof neon> | null = null;
let schemaReady: Promise<void> | null = null;

export function getSql() {
  if (client) return client;
  const url = connectionString();
  if (!url) throw new DatabaseNotConfiguredError();
  client = neon(url);
  return client;
}

/**
 * Create the readings table once per process. Running this lazily means a
 * fresh database works without a manual migration step.
 */
export async function ensureSchema(): Promise<void> {
  const sql = getSql();
  if (!schemaReady) {
    schemaReady = (async () => {
      await sql`
        create table if not exists water_readings (
          id integer generated always as identity primary key,
          device_id text not null default 'esp32',
          water_temp_c double precision not null,
          servo_position double precision not null,
          recorded_at timestamptz not null default now()
        )
      `;
      await sql`
        create index if not exists water_readings_recorded_at_idx
          on water_readings (recorded_at desc, id desc)
      `;
    })().catch((error) => {
      schemaReady = null;
      throw error;
    });
  }
  return schemaReady;
}
