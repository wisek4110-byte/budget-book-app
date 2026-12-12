import { handle } from "@/lib/auth";
import { createTx, listTx } from "@/lib/notion";
import type { TxInput } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  return handle(req, () => listTx(q.get("from") || undefined, q.get("to") || undefined));
}

export async function POST(req: Request) {
  return handle(req, async () => {
    const body = (await req.json()) as { entries: TxInput[] };
    if (!Array.isArray(body.entries) || !body.entries.length) throw new Error("entries가 비어 있습니다.");
    for (const e of body.entries) {
      if (!e.title || !e.date || !(e.amount >= 0)) throw new Error("내역·날짜·금액을 확인하세요.");
    }
    return createTx(body.entries);
  });
}
