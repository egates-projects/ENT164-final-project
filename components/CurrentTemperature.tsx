"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { describeWeather, type CurrentWeather } from "@/lib/weather";
import { formatTemperature, toUnit, type Unit } from "@/lib/units";
import SensorReadings from "@/components/SensorReadings";

const REFRESH_MS = 60_000;

function formatWind(kph: number, unit: Unit): string {
  return unit === "F"
    ? `${Math.round(kph * 0.621371)} mph`
    : `${Math.round(kph)} km/h`;
}

function formatObservedAt(observedAt: string, timezone: string): string {
  const date = new Date(
    observedAt.length === 16 ? `${observedAt}:00` : observedAt,
  );
  try {
    return new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      minute: "2-digit",
      timeZone: timezone,
    }).format(date);
  } catch {
    return observedAt;
  }
}

type Props = {
  initialWeather: CurrentWeather | null;
  initialError?: string;
};

export default function CurrentTemperature({
  initialWeather,
  initialError,
}: Props) {
  const [weather, setWeather] = useState<CurrentWeather | null>(
    initialError ? null : initialWeather,
  );
  const [error, setError] = useState<string | undefined>(initialError);
  const [unit, setUnit] = useState<Unit>("F");
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const response = await fetch("/api/temperature", { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) {
        throw new Error(body?.error ?? "Unable to load weather data.");
      }
      setWeather(body as CurrentWeather);
      setError(undefined);
      setLastUpdated(Date.now());
    } catch (refreshError) {
      setError(
        refreshError instanceof Error
          ? refreshError.message
          : "Unable to load weather data.",
      );
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    // Set after mount so the server and client render the same text.
    if (initialWeather) setLastUpdated(Date.now());
    timer.current = setInterval(refresh, REFRESH_MS);
    return () => {
      if (timer.current) clearInterval(timer.current);
    };
  }, [initialWeather, refresh]);

  const condition = useMemo(
    () => (weather ? describeWeather(weather.weatherCode) : null),
    [weather],
  );

  function handleSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = query.trim();
    if (!value) return;
    // Open-Meteo geocoding, then reload the page for that location.
    fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
        value,
      )}&count=1&language=en&format=json`,
    )
      .then((response) => response.json())
      .then((data) => {
        const hit = data?.results?.[0];
        if (!hit) {
          setError(`No location found for “${value}”.`);
          return;
        }
        const label = [hit.name, hit.admin1, hit.country_code]
          .filter(Boolean)
          .join(", ");
        const params = new URLSearchParams({
          lat: String(hit.latitude),
          lon: String(hit.longitude),
          place: label,
        });
        window.location.search = params.toString();
      })
      .catch(() => setError("Could not look up that location."));
  }

  return (
    <main className="page">
      <section className="card" aria-live="polite">
        <header className="card-header">
          <div>
            <p className="eyebrow">Right now</p>
            <h1 className="place">{weather?.place ?? "Current temperature"}</h1>
            {weather && (
              <p className="coords">
                {weather.latitude.toFixed(3)}, {weather.longitude.toFixed(3)}
              </p>
            )}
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

        {weather ? (
          <>
            <div className="reading">
              <span className="icon" aria-hidden="true">
                {condition?.icon}
              </span>
              <span className="degrees">
                {formatTemperature(weather.temperatureC, unit)}
              </span>
              <span className="unit-mark">{unit}</span>
            </div>
            <p className="condition">
              {condition?.label} · Feels like{" "}
              {formatTemperature(weather.apparentC, unit)}
            </p>

            <dl className="stats">
              <div>
                <dt>Humidity</dt>
                <dd>{Math.round(weather.humidity)}%</dd>
              </div>
              <div>
                <dt>Wind</dt>
                <dd>{formatWind(weather.windKph, unit)}</dd>
              </div>
              <div>
                <dt>Observed</dt>
                <dd>{formatObservedAt(weather.observedAt, weather.timezone)}</dd>
              </div>
            </dl>
          </>
        ) : (
          <div className="reading placeholder">
            <span className="degrees">—</span>
          </div>
        )}

        <SensorReadings unit={unit} />

        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}

        <div className="actions">
          <button
            type="button"
            className="button"
            onClick={refresh}
            disabled={refreshing}
          >
            {refreshing ? "Refreshing…" : "Refresh now"}
          </button>
          <span className="timestamp">
            {lastUpdated
              ? `Updated ${new Date(lastUpdated).toLocaleTimeString()} · auto-refreshes every 60s`
              : "No reading yet"}
          </span>
        </div>

        <form className="search" onSubmit={handleSearch}>
          <label htmlFor="location">Check another place</label>
          <div className="search-row">
            <input
              id="location"
              name="location"
              placeholder="e.g. Boston, MA"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              autoComplete="off"
            />
            <button type="submit" className="button secondary">
              Go
            </button>
          </div>
        </form>
      </section>

      <p className="credit">
        Live data from{" "}
        <a href="https://open-meteo.com/" rel="noreferrer" target="_blank">
          Open-Meteo
        </a>
      </p>
    </main>
  );
}
