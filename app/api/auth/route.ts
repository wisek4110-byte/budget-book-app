import { NextResponse } from "next/server";
import { checkAuth } from "@/lib/auth";
import { env } from "@/lib/config";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const denied = checkAuth(req);
  if (denied) return denied;
  return NextResponse.json({ ok: true, passwordRequired: !!env.password });
}
