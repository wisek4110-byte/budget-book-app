import { handle } from "@/lib/auth";
import { getSettings, saveSettings } from "@/lib/notion";
import type { Settings } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return handle(req, async () => ({ settings: await getSettings() }));
}

export async function PUT(req: Request) {
  return handle(req, async () => {
    const s = (await req.json()) as Settings;
    if (!s || !Array.isArray(s.actions)) throw new Error("잘못된 설정 형식입니다.");
    await saveSettings(s);
    return { ok: true };
  });
}
