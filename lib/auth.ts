import { NextResponse } from "next/server";
import { env } from "./config";

// APP_PASSWORD가 설정되어 있으면 모든 API 요청에 x-app-key 헤더가 필요합니다.
export function checkAuth(req: Request): NextResponse | null {
  if (!env.password) return null;
  if (req.headers.get("x-app-key") === env.password) return null;
  return NextResponse.json({ error: "unauthorized" }, { status: 401 });
}

export async function handle<T>(req: Request, fn: () => Promise<T>) {
  const denied = checkAuth(req);
  if (denied) return denied;
  try {
    return NextResponse.json(await fn());
  } catch (e: any) {
    console.error(e);
    return NextResponse.json({ error: e?.message || String(e) }, { status: 500 });
  }
}
