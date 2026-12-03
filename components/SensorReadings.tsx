"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Reading } from "@/lib/readings";
import { formatTemperature, type Unit } from "@/lib/units";

const POLL_MS = 5_000;

type Props = {
  unit: Unit;
};

function formatReceived(iso: string): string {
  try {
    return new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      minute: "2-digit",
      second: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export default function SensorReadings({ unit }: Props) {
  const [latest, setLatest] = useState<Reading | null>(null);
  const [error, setError] = useState<string>();
  const [loaded, setLoaded] = useState(false);
  const inFlight = useRef(false);

  const load = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    try {
      const response = await fetch("/api/readings?limit=1", {
        cache: "no-store",
      });
      const body = await response.json();
      if (!response.ok) {
        throw new Error(body?.error ?? "Unable to load sensor readings.");
      }
      const readings = Array.isArray(body?.readings) ? body.readings : [];
      setLatest(readings[0] ?? null);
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

  return (
    <section className="sensor" aria-labelledby="sensor-heading">
      <div className="sensor-header">
        <h2 id="sensor-heading">
          Device sensor
          {latest && <span className="device-tag">{latest.deviceId}</span>}
        </h2>
        <span className={latest ? "live" : "live idle"}>
          <span className="live-dot" aria-hidden="true" />
          {latest ? "Live" : "Waiting"}
        </span>
      </div>

      <div className="sensor-grid">
        <div className="sensor-item">
          <span className="sensor-value">
            {latest ? formatTemperature(latest.temperatureC, unit) : "—"}
          </span>
          <span className="sensor-label">Temperature</span>
        </div>
        <div className="sensor-item">
          <span className="sensor-value">
            {latest ? `${Math.round(latest.humidity)}%` : "—"}
          </span>
          <span className="sensor-label">Humidity</span>
        </div>
      </div>

      <p className={error ? "sensor-note sensor-error" : "sensor-note"}>
        {error
          ? error
          : latest
            ? `Received ${formatReceived(latest.recordedAt)} · checking every 5 s`
            : loaded
              ? "Waiting for the first reading from the device."
              : "Connecting to the sensor feed…"}
      </p>
    </section>
  );
}
