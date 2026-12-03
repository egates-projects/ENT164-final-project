-- Readings posted by the ESP32: water temperature from the probe and the
-- commanded servo position. The app creates this automatically on first use
-- (see lib/db.ts), but the statements are kept here for manual setup.

create table if not exists water_readings (
  id integer generated always as identity primary key,
  device_id text not null default 'esp32',
  water_temp_c double precision not null,
  servo_position double precision not null,
  recorded_at timestamptz not null default now()
);

create index if not exists water_readings_recorded_at_idx
  on water_readings (recorded_at desc, id desc);
