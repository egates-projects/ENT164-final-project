"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Reading } from "@/lib/readings";
import { formatTemperature, type Unit } from "@/lib/units";

const POLL_MS = 5_000;
const HISTORY_LIMIT = 20;

function formatReadingTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;

  const sameDay = date.toDateString() === new Date().toDateString();
  try {
    return new Intl.DateTimeFormat("en-US", {
      ...(sameDay ? {} : { month: "short", day: "numeric" }),
      hour: "numeric",
      minute: "2-digit",
      second: "2-digit",
    }).format(date);
  } catch {
    return iso;
  }
}

export default function SensorReadings() {
  const [unit, setUnit] = useState<Unit>("F");
  const [readings, setReadings] = useState<Reading[]>([]);
  const [error, setError] = useState<string>();
  const [loaded, setLoaded] = useState(false);
  const inFlight = useRef(false);

  const load = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    try {
      const response = await fetch(`/api/readings?limit=${HISTORY_LIMIT}`, {
        cache: "no-store",
      });
      const body = await response.json();
      if (!response.ok) {
        throw new Error(body?.error ?? "Unable to load sensor readings.");
      }
      setReadings(Array.isArray(body?.readings) ? body.readings : []);
      setError(undefined);
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Unable to load sensor readings.",
      );
    } finally {
      inFlight.current = false;
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    load();
    const id = setInterval(load, POLL_MS);
    return () => clearInterval(id);
  }, [load]);

  const latest = readings[0] ?? null;

  return (
    <main className="page">
      <section className="card" aria-labelledby="page-heading">
        <header className="card-header">
          <div>
            <p className="eyebrow">Live readings</p>
            <h1 className="place" id="page-heading">
              Water sensor
              {latest && <span className="device-tag">{latest.deviceId}</span>}
            </h1>
          </div>
          <div className="unit-toggle" role="group" aria-label="Temperature unit">
            {(["F", "C"] as Unit[]).map((option) => (
              <button
                key={option}
                type="button"
                className={option === unit ? "unit active" : "unit"}
                aria-pressed={option === unit}
                onClick={() => setUnit(option)}
              >
                °{option}
              </button>
            ))}
          </div>
        </header>

        <div className="sensor-grid">
          <div className="sensor-item">
            <span className="sensor-value">
              {latest ? formatTemperature(latest.waterTempC, unit) : "—"}
            </span>
            <span className="sensor-label">Water temperature</span>
          </div>
          <div className="sensor-item">
            <span className="sensor-value">
              {latest ? `${Math.round(latest.servoPosition)}°` : "—"}
            </span>
            <span className="sensor-label">Servo position</span>
          </div>
        </div>

        <p className={error ? "sensor-note sensor-error" : "sensor-note"}>
          {error ? (
            error
          ) : latest ? (
            <>
              <span className="live">
                <span className="live-dot" aria-hidden="true" />
                Live
              </span>
              <span>
                · Received {formatReadingTime(latest.recordedAt)} · checking every 5 s
              </span>
            </>
          ) : loaded ? (
            "Waiting for the first reading from the device."
          ) : (
            "Connecting to the sensor feed…"
          )}
        </p>

        {readings.length > 0 && (
          <div className="history">
            <div className="history-scroll">
              <table>
                <caption className="visually-hidden">
                  Recent sensor readings, newest first
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Time</th>
                    <th scope="col" className="numeric">
                      Water
                    </th>
                    <th scope="col" className="numeric">
                      Servo
                    </th>
                    <th scope="col" className="device-column">
                      Device
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {readings.map((reading) => (
                    <tr key={reading.id}>
                      <td className="time">
                        {formatReadingTime(reading.recordedAt)}
                      </td>
                      <td className="numeric">
                        {formatTemperature(reading.waterTempC, unit, 1)}
                      </td>
                      <td className="numeric">
                        {Math.round(reading.servoPosition)}°
                      </td>
                      <td className="device-column">{reading.deviceId}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="history-note">
              Showing the {readings.length} most recent readings
            </p>
          </div>
        )}
      </section>
    </main>
  );
}
