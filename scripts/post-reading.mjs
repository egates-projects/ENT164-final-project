#!/usr/bin/env node
/**
 * Emulates the ESP32 while it is unplugged: POSTs a water temperature and
 * servo position reading to the app every 5 seconds.
 *
 *   node scripts/post-reading.mjs
 *   node scripts/post-reading.mjs --url https://my-app.vercel.app/api/readings
 *   node scripts/post-reading.mjs --water 24.6 --servo 90 --once
 *
 * Config can also come from environment variables (POST_WATER, POST_SERVO,
 * POST_INTERVAL_SECONDS, READINGS_URL, READINGS_API_KEY).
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
const unit = (option("unit") ?? "c").toLowerCase();

const fixedWater = numberOption("water");
const fixedServo = numberOption("servo");

// Random-walk water temperature and a sweeping servo, used for whichever
// values are not supplied on the command line.
let water = 24.2;
let servo = 0;
let servoStep = 15;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function nextReading() {
  if (fixedWater === undefined) {
    water = clamp(water + (Math.random() - 0.5) * 0.3, 18, 32);
  }
  if (fixedServo === undefined) {
    if (servo >= 180) servoStep = -15;
    if (servo <= 0) servoStep = 15;
    servo = clamp(servo + servoStep, 0, 180);
  }

  return {
    water_temperature: Number((fixedWater ?? water).toFixed(1)),
    servo_position: Math.round(fixedServo ?? servo),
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
        water_temperature: reading.water_temperature,
        servo_position: reading.servo_position,
        unit,
        device,
      }),
    });

    const text = await response.text();
    if (response.ok) {
      console.log(
        `↑ ${reading.water_temperature}°${unit.toUpperCase()} water / ${reading.servo_position}° servo → ${response.status} ${text}`,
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
