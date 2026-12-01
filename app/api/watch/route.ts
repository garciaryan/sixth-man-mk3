import { NextResponse } from "next/server";
import { getDb } from "@/lib/db.ts";
import { currentGuid } from "@/lib/server.ts";
import { handleWatch } from "@/lib/watch.ts";

// Star / unstar a player for the signed-in manager (the middleware already required a session).
export async function POST(request: Request): Promise<Response> {
  const guid = await currentGuid();
  if (!guid) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const body = await request.json().catch(() => null);
  const r = handleWatch(getDb(), guid, request.headers.get("content-type"), body);
  return NextResponse.json(r.body, { status: r.status });
}
