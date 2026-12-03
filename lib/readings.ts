import { ensureSchema, getSql } from "@/lib/db";

export type Reading = {
  id: number;
  deviceId: string;
  temperatureC: number;
  humidity: number;
  /** ISO 8601 timestamp, always UTC. */
  recordedAt: string;
};

export type NewReading = {
  deviceId: string;
  temperatureC: number;
  humidity: number;
};

export const MAX_LIMIT = 500;
export const DEFAULT_LIMIT = 60;

/** Temperature range accepted for a stored reading, in Celsius. */
const MIN_TEMPERATURE_C = -90;
const MAX_TEMPERATURE_C = 60;

type ParseResult =
  | { ok: true; value: NewReading }
  | { ok: false; error: string };

function readNumber(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
}

/**
 * Validate a POST body. Accepts `temperature`/`temperature_c` and
 * `humidity`/`humidity_pct`, plus an optional `unit` ("c" or "f") and
 * `device` id. Values are normalised to Celsius before storage.
 */
export function parseReading(body: unknown): ParseResult {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return {
      ok: false,
      error: "Send a JSON object with temperature and humidity.",
    };
  }

  const record = body as Record<string, unknown>;
  const rawTemperature = readNumber(
    record.temperature ?? record.temperature_c ?? record.temperatureC ?? record.temp,
  );
  const humidity = readNumber(
    record.humidity ?? record.humidity_pct ?? record.humidityPct,
  );

  if (rawTemperature === undefined) {
    return {
      ok: false,
      error:
        'temperature is required and must be a number, e.g. {"temperature": 21.5, "humidity": 48}.',
    };
  }
  if (humidity === undefined) {
    return {
      ok: false,
      error: "humidity is required and must be a number between 0 and 100.",
    };
  }

  const unit = String(record.unit ?? "c").trim().toLowerCase();
  if (!["c", "celsius", "f", "fahrenheit"].includes(unit)) {
    return { ok: false, error: 'unit must be "c" or "f".' };
  }
  const temperatureC =
    unit === "f" || unit === "fahrenheit"
      ? ((rawTemperature - 32) * 5) / 9
      : rawTemperature;

  if (temperatureC < MIN_TEMPERATURE_C || temperatureC > MAX_TEMPERATURE_C) {
    return {
      ok: false,
      error: `temperature must be between ${MIN_TEMPERATURE_C} and ${MAX_TEMPERATURE_C} °C (or the Fahrenheit equivalent).`,
    };
  }

  if (humidity < 0 || humidity > 100) {
    return { ok: false, error: "humidity must be between 0 and 100." };
  }

  const rawDevice = record.device ?? record.device_id ?? record.deviceId;
  const deviceId =
    typeof rawDevice === "string" && rawDevice.trim()
      ? rawDevice.trim().slice(0, 64)
      : "esp32";

  return {
    ok: true,
    value: {
      deviceId,
      temperatureC: Number(temperatureC.toFixed(2)),
      humidity: Number(humidity.toFixed(2)),
    },
  };
}

export function parseLimit(value: string | null): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 1) return DEFAULT_LIMIT;
  return Math.min(Math.floor(parsed), MAX_LIMIT);
}

type ReadingRow = {
  id: number | string;
  device_id: string;
  temperature_c: number | string;
  humidity_pct: number | string;
  recorded_at: string | Date;
};

function toReading(row: ReadingRow): Reading {
  return {
    id: Number(row.id),
    deviceId: row.device_id,
    temperatureC: Number(row.temperature_c),
    humidity: Number(row.humidity_pct),
    recordedAt: new Date(row.recorded_at).toISOString(),
  };
}

export async function addReading(input: NewReading): Promise<Reading> {
  await ensureSchema();
  const sql = getSql();

  const rows = (await sql`
    insert into readings (device_id, temperature_c, humidity_pct)
    values (${input.deviceId}, ${input.temperatureC}, ${input.humidity})
    returning id, device_id, temperature_c, humidity_pct, recorded_at
  `) as ReadingRow[];

  return toReading(rows[0]);
}

/** Most recent readings first. */
export async function listReadings(limit = DEFAULT_LIMIT): Promise<Reading[]> {
  await ensureSchema();
  const sql = getSql();

  const rows = (await sql`
    select id, device_id, temperature_c, humidity_pct, recorded_at
    from readings
    order by recorded_at desc, id desc
    limit ${limit}
  `) as ReadingRow[];

  return rows.map(toReading);
}
