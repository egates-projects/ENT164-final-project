import { NextResponse } from "next/server";
import { getCurrentWeather, resolveLocation } from "@/lib/weather";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const location = resolveLocation(searchParams);

  try {
    const weather = await getCurrentWeather(location);
    return NextResponse.json(weather, {
      headers: { "Cache-Control": "no-store, max-age=0" },
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unable to load weather data.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
