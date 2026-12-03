import { ensureSchema, getSql } from "@/lib/db";

export type Reading = {
  id: number;
  deviceId: string;
  /** Water temperature reported by the probe, in Celsius. */
  waterTempC: number;
  /** Commanded servo angle in degrees (0–180). */
  servoPosition: number;
  /** ISO 8601 timestamp, always UTC. */
  recordedAt: string;
};

export type NewReading = {
  deviceId: string;
  waterTempC: number;
  servoPosition: number;
};

export const MAX_LIMIT = 500;
export const DEFAULT_LIMIT = 60;

/** Plausible range for a water probe, in Celsius. */
const MIN_WATER_TEMP_C = -10;
const MAX_WATER_TEMP_C = 110;

export const MIN_SERVO_POSITION = 0;
export const MAX_SERVO_POSITION = 180;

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
 * Validate a POST body. Accepts `water_temperature` (or `water_temp` /
 * `temperature`) and `servo_position` (or `servo` / `angle`), plus an optional
 * `unit` ("c" or "f", for the water probe) and `device` id. Water temperature
 * is normalised to Celsius before storage; the servo stays in degrees.
 */
export function parseReading(body: unknown): ParseResult {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return {
      ok: false,
      error:
        "Send a JSON object with water_temperature and servo_position.",
    };
  }

  const record = body as Record<string, unknown>;
  const rawWaterTemp = readNumber(
    record.water_temperature ??
      record.waterTemperature ??
      record.water_temp ??
      record.waterTemp ??
      record.temperature ??
      record.temperature_c,
  );
  const servoPosition = readNumber(
    record.servo_position ??
      record.servoPosition ??
      record.servo ??
      record.position ??
      record.angle,
  );

  if (rawWaterTemp === undefined) {
    return {
      ok: false,
      error:
        'water_temperature is required and must be a number, e.g. {"water_temperature": 24.6, "servo_position": 90}.',
    };
  }
  if (servoPosition === undefined) {
    return {
      ok: false,
      error: `servo_position is required and must be a number between ${MIN_SERVO_POSITION} and ${MAX_SERVO_POSITION} degrees.`,
    };
  }

  const unit = String(record.unit ?? "c").trim().toLowerCase();
  if (!["c", "celsius", "f", "fahrenheit"].includes(unit)) {
    return { ok: false, error: 'unit must be "c" or "f".' };
  }
  const waterTempC =
    unit === "f" || unit === "fahrenheit"
      ? ((rawWaterTemp - 32) * 5) / 9
      : rawWaterTemp;

  if (waterTempC < MIN_WATER_TEMP_C || waterTempC > MAX_WATER_TEMP_C) {
    return {
      ok: false,
      error: `water_temperature must be between ${MIN_WATER_TEMP_C} and ${MAX_WATER_TEMP_C} °C (or the Fahrenheit equivalent).`,
    };
  }

  if (servoPosition < MIN_SERVO_POSITION || servoPosition > MAX_SERVO_POSITION) {
    return {
      ok: false,
      error: `servo_position must be between ${MIN_SERVO_POSITION} and ${MAX_SERVO_POSITION} degrees.`,
    };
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
      waterTempC: Number(waterTempC.toFixed(2)),
      servoPosition: Number(servoPosition.toFixed(1)),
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
  water_temp_c: number | string;
  servo_position: number | string;
  recorded_at: string | Date;
};

function toReading(row: ReadingRow): Reading {
  return {
    id: Number(row.id),
    deviceId: row.device_id,
    waterTempC: Number(row.water_temp_c),
    servoPosition: Number(row.servo_position),
    recordedAt: new Date(row.recorded_at).toISOString(),
  };
}

export async function addReading(input: NewReading): Promise<Reading> {
  await ensureSchema();
  const sql = getSql();

  const rows = (await sql`
    insert into water_readings (device_id, water_temp_c, servo_position)
    values (${input.deviceId}, ${input.waterTempC}, ${input.servoPosition})
    returning id, device_id, water_temp_c, servo_position, recorded_at
  `) as ReadingRow[];

  return toReading(rows[0]);
}

/** Most recent readings first. */
export async function listReadings(limit = DEFAULT_LIMIT): Promise<Reading[]> {
  await ensureSchema();
  const sql = getSql();

  const rows = (await sql`
    select id, device_id, water_temp_c, servo_position, recorded_at
    from water_readings
    order by recorded_at desc, id desc
    limit ${limit}
  `) as ReadingRow[];

  return rows.map(toReading);
}
