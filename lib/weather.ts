export type Location = {
  name: string;
  latitude: number;
  longitude: number;
};

export type CurrentWeather = {
  place: string;
  latitude: number;
  longitude: number;
  /** Canonical values are metric; the UI converts to the user's unit. */
  temperatureC: number;
  apparentC: number;
  humidity: number;
  windKph: number;
  windDirection: number;
  isDay: boolean;
  weatherCode: number;
  /** Local wall-clock time reported by the weather service, e.g. "2026-12-03T10:45". */
  observedAt: string;
  timezone: string;
};

export type WeatherCondition = {
  label: string;
  icon: string;
};

/** Default location: Medford, MA (Tufts campus). Override with env vars. */
export const DEFAULT_LOCATION: Location = {
  name: "Medford, MA",
  latitude: 42.4075,
  longitude: -71.119,
};

function numberFromEnv(value: string | undefined): number | undefined {
  if (!value) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export function defaultLocation(): Location {
  return {
    name: process.env.WEATHER_PLACE?.trim() || DEFAULT_LOCATION.name,
    latitude:
      numberFromEnv(process.env.WEATHER_LATITUDE) ?? DEFAULT_LOCATION.latitude,
    longitude:
      numberFromEnv(process.env.WEATHER_LONGITUDE) ?? DEFAULT_LOCATION.longitude,
  };
}

/**
 * Build a location from URL search params, falling back to the configured
 * default when the params are missing or invalid.
 */
export function resolveLocation(params: URLSearchParams): Location {
  const fallback = defaultLocation();
  const latitude = numberFromEnv(params.get("lat") ?? undefined);
  const longitude = numberFromEnv(params.get("lon") ?? undefined);
  const name = params.get("place")?.trim();

  const validLatitude = latitude !== undefined && Math.abs(latitude) <= 90;
  const validLongitude = longitude !== undefined && Math.abs(longitude) <= 180;

  return {
    name: name || (validLatitude && validLongitude ? "Selected location" : fallback.name),
    latitude: validLatitude ? latitude : fallback.latitude,
    longitude: validLongitude ? longitude : fallback.longitude,
  };
}

type OpenMeteoResponse = {
  latitude: number;
  longitude: number;
  timezone: string;
  current_units?: Record<string, string>;
  current?: {
    time?: string;
    temperature_2m?: number;
    apparent_temperature?: number;
    relative_humidity_2m?: number;
    wind_speed_10m?: number;
    wind_direction_10m?: number;
    is_day?: number;
    weather_code?: number;
  };
};

export async function getCurrentWeather(
  location: Location,
): Promise<CurrentWeather> {
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.searchParams.set("latitude", String(location.latitude));
  url.searchParams.set("longitude", String(location.longitude));
  url.searchParams.set(
    "current",
    [
      "temperature_2m",
      "apparent_temperature",
      "relative_humidity_2m",
      "wind_speed_10m",
      "wind_direction_10m",
      "is_day",
      "weather_code",
    ].join(","),
  );
  url.searchParams.set("temperature_unit", "celsius");
  url.searchParams.set("wind_speed_unit", "kmh");
  url.searchParams.set("timezone", "auto");

  const response = await fetch(url, {
    cache: "no-store",
    headers: { Accept: "application/json" },
  });

  if (!response.ok) {
    throw new Error(`Weather service returned ${response.status}.`);
  }

  const data = (await response.json()) as OpenMeteoResponse;
  const current = data.current;

  if (!current || typeof current.temperature_2m !== "number") {
    throw new Error("Weather service did not return a current temperature.");
  }

  return {
    place: location.name,
    latitude: data.latitude ?? location.latitude,
    longitude: data.longitude ?? location.longitude,
    temperatureC: current.temperature_2m,
    apparentC: current.apparent_temperature ?? current.temperature_2m,
    humidity: current.relative_humidity_2m ?? 0,
    windKph: current.wind_speed_10m ?? 0,
    windDirection: current.wind_direction_10m ?? 0,
    isDay: current.is_day !== 0,
    weatherCode: current.weather_code ?? 0,
    observedAt: current.time ?? new Date().toISOString(),
    timezone: data.timezone ?? "UTC",
  };
}

/** Human-readable label and emoji for a WMO weather code. */
export function describeWeather(code: number): WeatherCondition {
  if (code === 0) return { label: "Clear sky", icon: "☀️" };
  if (code === 1) return { label: "Mainly clear", icon: "🌤️" };
  if (code === 2) return { label: "Partly cloudy", icon: "⛅" };
  if (code === 3) return { label: "Overcast", icon: "☁️" };
  if (code === 45 || code === 48) return { label: "Fog", icon: "🌫️" };
  if (code >= 51 && code <= 57) return { label: "Drizzle", icon: "🌦️" };
  if (code >= 61 && code <= 67) return { label: "Rain", icon: "🌧️" };
  if (code >= 71 && code <= 77) return { label: "Snow", icon: "🌨️" };
  if (code >= 80 && code <= 82) return { label: "Rain showers", icon: "🌦️" };
  if (code === 85 || code === 86) return { label: "Snow showers", icon: "🌨️" };
  if (code >= 95) return { label: "Thunderstorm", icon: "⛈️" };
  return { label: "Unknown conditions", icon: "🌡️" };
}
