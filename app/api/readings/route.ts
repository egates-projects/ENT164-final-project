import { NextResponse } from "next/server";
import { DatabaseNotConfiguredError } from "@/lib/db";
import {
  addReading,
  listReadings,
  parseLimit,
  parseReading,
} from "@/lib/readings";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Optional shared secret. When READINGS_API_KEY is set, POSTs must send it as
 * `x-api-key: <key>` or `Authorization: Bearer <key>`.
 */
function isAuthorised(request: Request): boolean {
  const key = process.env.READINGS_API_KEY?.trim();
  if (!key) return true;

  const bearer = request.headers.get("authorization") ?? "";
  const token = bearer.toLowerCase().startsWith("bearer ")
    ? bearer.slice(7).trim()
    : "";

  return token === key || request.headers.get("x-api-key")?.trim() === key;
}

function failure(error: unknown, status: number) {
  const message =
    error instanceof Error ? error.message : "Something went wrong.";
  if (!(error instanceof DatabaseNotConfiguredError)) {
    console.error("Readings API error:", error);
  }
  return NextResponse.json({ error: message }, { status });
}

export async function POST(request: Request) {
  if (!isAuthorised(request)) {
    return NextResponse.json(
      { error: "Missing or invalid API key." },
      { status: 401 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Body must be valid JSON." },
      { status: 400 },
    );
  }

  const parsed = parseReading(body);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  try {
    const reading = await addReading(parsed.value);
    return NextResponse.json({ reading }, { status: 201 });
  } catch (error) {
    const status = error instanceof DatabaseNotConfiguredError ? 503 : 500;
    return failure(error, status);
  }
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const limit = parseLimit(searchParams.get("limit"));

  try {
    const readings = await listReadings(limit);
    return NextResponse.json(
      { readings },
      { headers: { "Cache-Control": "no-store, max-age=0" } },
    );
  } catch (error) {
    const status = error instanceof DatabaseNotConfiguredError ? 503 : 500;
    return failure(error, status);
  }
}
