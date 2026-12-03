-- Readings posted by the ESP32 sensor.
-- The app creates this automatically on first use (see lib/db.ts), but the
-- statements are kept here so the schema can also be applied by hand.

create table if not exists readings (
  id integer generated always as identity primary key,
  device_id text not null default 'esp32',
  temperature_c double precision not null,
  humidity_pct double precision not null,
  recorded_at timestamptz not null default now()
);

create index if not exists readings_recorded_at_idx
  on readings (recorded_at desc, id desc);
