# ENT164 — Current Temperature

A small [Next.js](https://nextjs.org) app for [Vercel](https://vercel.com) that shows
the **current temperature** for a location, with feels-like, humidity, wind, conditions,
a °F/°C toggle, and a 60-second auto-refresh.

Live data comes from [Open-Meteo](https://open-meteo.com/), which needs no API key.

## Run locally

```bash
npm install
npm run dev      # http://localhost:3000
```

## Deploy to Vercel

1. Import this repository at <https://vercel.com/new>. The framework is detected as
   Next.js, so no settings are needed.
2. Optional: set `WEATHER_PLACE`, `WEATHER_LATITUDE` and `WEATHER_LONGITUDE` under
   **Project → Settings → Environment Variables** to change the default location
   (it defaults to Medford, MA).
3. Deploy.

Or from the CLI:

```bash
npx vercel --prod
```

## How it works

| Path | Purpose |
| --- | --- |
| `app/page.tsx` | Server component: loads the first reading at request time |
| `components/CurrentTemperature.tsx` | Client UI: unit toggle, countdown refresh, location search |
| `app/api/temperature/route.ts` | JSON endpoint returning the current reading (`GET /api/temperature`) |
| `lib/weather.ts` | Open-Meteo client, location resolution, WMO weather-code labels |

The page is rendered dynamically, so every visit and every refresh hits the live
weather API instead of a stale build-time snapshot.

### Options

- Default location: `WEATHER_PLACE`, `WEATHER_LATITUDE`, `WEATHER_LONGITUDE`
  environment variables (see `.env.example`).
- Any location by URL: `/?lat=42.36&lon=-71.06&place=Boston`.
- The "Check another place" box geocodes a city name with Open-Meteo and reloads the
  page for it.
