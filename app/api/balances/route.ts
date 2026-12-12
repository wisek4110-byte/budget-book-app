import { handle } from "@/lib/auth";
import { allTx, getMeta } from "@/lib/notion";
import type { Balance } from "@/lib/types";

export const dynamic = "force-dynamic";

const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (y: number, m: number, d: number) => {
  const dt = new Date(Date.UTC(y, m, d));
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
};

// 예산 기준일(B) 기준 이번 예산 기간: B일 ~ 다음 달 B-1일
function period(today: string, baseDay: number) {
  const [y, m, d] = today.split("-").map(Number);
  const startMonth = d >= baseDay ? m - 1 : m - 2; // 0-based month
  return { start: ymd(y, startMonth, baseDay), end: ymd(y, startMonth + 1, baseDay - 1) };
}

export async function GET(req: Request) {
  const today = new URL(req.url).searchParams.get("today") || new Date().toISOString().slice(0, 10);
  return handle(req, async () => {
    const [meta, txs] = await Promise.all([getMeta(), allTx()]);
    const spendType = new Set(meta.types.filter((t) => t.name.includes("지출")).map((t) => t.id));
    const out: Balance[] = meta.accounts.map((a) => {
      const mine = txs.filter((t) => t.accountIds.includes(a.id) && t.date <= today);
      const balance = mine.reduce((s, t) => s + (t.signed ?? 0), 0);
      let p: { start: string; end: string } | null = null;
      let spent = 0;
      if (a.baseDay) {
        p = period(today, a.baseDay);
        spent = mine
          .filter((t) => t.date >= p!.start && t.date <= p!.end && t.typeIds.some((id) => spendType.has(id)))
          .reduce((s, t) => s + t.amount, 0);
      }
      return {
        id: a.id,
        name: a.name,
        kinds: a.kinds,
        description: a.description,
        balance,
        budget: a.budget,
        baseDay: a.baseDay,
        periodStart: p?.start ?? null,
        periodEnd: p?.end ?? null,
        periodSpent: spent,
        briefing: a.briefing,
      };
    });
    return out;
  });
}
