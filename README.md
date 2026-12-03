# ENT164 — Current Temperature

A [Next.js](https://nextjs.org) app for [Vercel](https://vercel.com) that shows the
current outdoor temperature for a location, and stores temperature/humidity readings
posted by an ESP32 sensor in a [Neon](https://neon.tech) Postgres database.

- Outdoor weather: [Open-Meteo](https://open-meteo.com/), no API key needed.
- Indoor readings: `POST /api/readings` → Neon → live on the dashboard every 5 s.

## Run locally

```bash
npm install
vercel env pull .env.local   # brings down DATABASE_URL from your Vercel project
npm run dev                  # http://localhost:3000
```

If you are not using Vercel locally, put `DATABASE_URL` in `.env.local` yourself.
See `.env.example` for every variable.

## Storing sensor readings

The dashboard polls the newest row every 5 seconds, shows it in the sensor panel,
and lists the 20 most recent readings in a table (newest first). Your ESP32 (or the
included simulator) is what writes rows, also every 5 seconds.

### API

`POST /api/readings` — JSON body:

```json
{
  "temperature": 21.5,
  "humidity": 48.2,
  "unit": "c",
  "device": "esp32-lab"
}
```

| Field | Required | Notes |
| --- | --- | --- |
| `temperature` | yes | Number. °C by default; set `"unit": "f"` for °F. |
| `humidity` | yes | Number, 0–100 (%). |
| `unit` | no | `"c"` (default) or `"f"`. |
| `device` | no | Free-text id shown on the dashboard. Defaults to `esp32`. |

Returns `201` with `{ "reading": { "id", "deviceId", "temperatureC", "humidity", "recordedAt" } }`.
`GET /api/readings?limit=60` returns `{ "readings": [...] }`, newest first.
Readings are stored in Celsius regardless of the unit you send.

If `READINGS_API_KEY` is set, POSTs must include it as `x-api-key: <key>` or
`Authorization: Bearer <key>`; otherwise they get `401`.

The `readings` table and its index are created automatically on first use. The same
statements are in `db/schema.sql` if you prefer to apply them by hand.

### ESP32 sketch

```cpp
#include <WiFi.h>
#include <HTTPClient.h>

const char *READINGS_URL = "https://YOUR-APP.vercel.app/api/readings";
const char *API_KEY = "your-readings-api-key";  // leave "" if unset

void postReading(float tempC, float humidity) {
  if (WiFi.status() != WL_CONNECTED) return;

  HTTPClient http;
  http.begin(READINGS_URL);
  http.addHeader("Content-Type", "application/json");
  if (strlen(API_KEY) > 0) http.addHeader("x-api-key", API_KEY);

  String body = String("{\"temperature\":") + String(tempC, 1) +
                ",\"humidity\":" + String(humidity, 1) +
                ",\"unit\":\"c\",\"device\":\"esp32-lab\"}";

  int status = http.POST(body);
  Serial.printf("POST %d: %s\n", status, http.getString().c_str());
  http.end();
}

void loop() {
  static unsigned long last = 0;
  if (millis() - last >= 5000) {   // every 5 seconds
    last = millis();
    postReading(readTemperatureC(), readHumidity());  // your sensor reads
  }
}
```

### Test without the device

```bash
npm run simulate                                        # random walk, every 5 s
npm run simulate -- --temperature 23.4 --humidity 41 --once
npm run simulate -- --temperature 74.1 --humidity 41 --unit f --once
npm run simulate -- --url https://YOUR-APP.vercel.app/api/readings
```

## Deploy to Vercel

1. Import this repository at <https://vercel.com/new> (Next.js is detected).
2. Add the Neon database from the Vercel Marketplace (Storage → Neon) so
   `DATABASE_URL` is injected, or set it manually.
3. Optionally set `WEATHER_PLACE`, `WEATHER_LATITUDE`, `WEATHER_LONGITUDE`,
   `READINGS_API_KEY`.
4. Deploy, then point the ESP32 at `https://<your-app>/api/readings`.

## How it works

| Path | Purpose |
| --- | --- |
| `app/page.tsx` | Server component: loads the first outdoor reading at request time |
| `components/CurrentTemperature.tsx` | Client UI: unit toggle, 60 s weather refresh, location search |
| `components/SensorReadings.tsx` | Polls and displays the newest stored reading every 5 s |
| `app/api/temperature/route.ts` | Live outdoor weather JSON (`GET /api/temperature`) |
| `app/api/readings/route.ts` | Sensor ingest and history (`POST` / `GET /api/readings`) |
| `lib/weather.ts` | Open-Meteo client, location resolution, WMO weather-code labels |
| `lib/db.ts` | Neon serverless client, connection-string detection, auto schema |
| `lib/readings.ts` | Validation, insert and query helpers |
| `scripts/post-reading.mjs` | ESP32 stand-in that posts every 5 seconds |

The page is rendered dynamically, so every visit and refresh hits the live weather
API instead of a stale build-time snapshot.

### Options

- Default location: `WEATHER_PLACE`, `WEATHER_LATITUDE`, `WEATHER_LONGITUDE`.
- Any location by URL: `/?lat=42.36&lon=-71.06&place=Boston`.
- The "Check another place" box geocodes a city name with Open-Meteo and reloads
  the page for it.
