import CurrentTemperature from "@/components/CurrentTemperature";
import {
  getCurrentWeather,
  resolveLocation,
  type CurrentWeather,
} from "@/lib/weather";

export const dynamic = "force-dynamic";

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function Home({ searchParams }: PageProps) {
  const resolvedParams = await searchParams;
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(resolvedParams)) {
    if (typeof value === "string") search.set(key, value);
  }

  const location = resolveLocation(search);

  let weather: CurrentWeather | null = null;
  let error: string | undefined;

  try {
    weather = await getCurrentWeather(location);
  } catch (loadError) {
    error =
      loadError instanceof Error
        ? loadError.message
        : "Unable to load weather data.";
  }

  return (
    <CurrentTemperature initialWeather={weather} initialError={error} />
  );
}
