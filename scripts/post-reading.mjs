#!/usr/bin/env node
/**
 * Emulates the ESP32 while it is unplugged: POSTs a temperature and humidity
 * reading to the app every 5 seconds.
 *
 *   node scripts/post-reading.mjs
 *   node scripts/post-reading.mjs --url https://my-app.vercel.app/api/readings
 *   node scripts/post-reading.mjs --temperature 23.4 --humidity 41 --once
 *
 * Config can also come from environment variables.
 */

const args = process.argv.slice(2);

function option(name) {
  const index = args.indexOf(`--${name}`);
  const value = index === -1 ? undefined : args[index + 1];
  return value ?? process.env[`POST_${name.toUpperCase()}`];
}

function numberOption(name, envName = `POST_${name.toUpperCase()}`) {
  const value = Number(option(name) ?? process.env[envName]);
  return Number.isFinite(value) ? value : undefined;
}

const endpoint =
  option("url") ?? process.env.READINGS_URL ?? "http://localhost:3000/api/readings";
const apiKey = option("key") ?? process.env.READINGS_API_KEY;
const device = option("device") ?? "simulator";
const once = args.includes("--once");
const intervalSeconds =
  numberOption("interval", "POST_INTERVAL_SECONDS") ?? 5;

const fixedTemperature = numberOption("temperature");
const fixedHumidity = numberOption("humidity");
const unit = (option("unit") ?? "c").toLowerCase();

// Random-walk state, used for whichever values are not supplied.
let temperature = 21.4;
let humidity = 46;

function nextReading() {
  if (fixedTemperature === undefined) {
    temperature = Math.min(
      32,
      Math.max(15, temperature + (Math.random() - 0.5) * 0.6),
    );
  }
  if (fixedHumidity === undefined) {
    humidity = Math.min(85, Math.max(20, humidity + (Math.random() - 0.5) * 1.6));
  }

  return {
    temperature: Number((fixedTemperature ?? temperature).toFixed(1)),
    humidity: Number((fixedHumidity ?? humidity).toFixed(1)),
  };
}

let timer;

async function send() {
  const reading = nextReading();
  const headers = { "Content-Type": "application/json" };
  if (apiKey) headers["x-api-key"] = apiKey;

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify({
        temperature: reading.temperature,
        humidity: reading.humidity,
        unit,
        device,
      }),
    });

    const text = await response.text();
    if (response.ok) {
      console.log(
        `↑ ${reading.temperature}°${unit.toUpperCase()} / ${reading.humidity}% → ${response.status} ${text}`,
      );
    } else {
      console.error(`✗ ${response.status} ${text}`);
      if (response.status === 503) {
        console.error(
          "  No database in this environment. Set DATABASE_URL, or point --url at the deployed app.",
        );
      }
    }
  } catch (error) {
    console.error(`✗ Could not reach ${endpoint}: ${error.message}`);
  }
}

async function run() {
  await send();
  if (!once) timer = setTimeout(run, intervalSeconds * 1000);
}

console.log(
  `Posting to ${endpoint} every ${intervalSeconds}s${once ? " (once)" : ""}. Ctrl-C stops.`,
);
run();

process.on("SIGINT", () => {
  clearTimeout(timer);
  console.log("\nStopped.");
  process.exit(0);
});
