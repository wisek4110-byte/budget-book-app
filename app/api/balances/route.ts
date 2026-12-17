import { handle } from "@/lib/auth";
import { isSavingsAccount, monthsBetween } from "@/lib/accounts";
import { allTx, getMeta, getSavingsProducts } from "@/lib/notion";
import type { Balance, BalancesResponse, SavingsSummary } from "@/lib/types";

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
    const [meta, txs, products] = await Promise.all([getMeta(), allTx(), getSavingsProducts()]);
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
        savings: isSavingsAccount(a.kinds),
      };
    });

    // 예적금 상품별 모은 돈: 상품이 연결된 거래(오늘까지)의 금액 합. 출금(계산용 금액 < 0)은 뺌
    const ym = today.slice(0, 7);
    const savings: SavingsSummary[] = products.map((p) => {
      const mine = txs.filter((t) => t.savingsIds.includes(p.id) && t.date && t.date <= today);
      let saved = 0, count = 0, paidThisMonth = false;
      let lastDate: string | null = null;
      for (const t of mine) {
        const out = t.signed != null && t.signed < 0;
        saved += out ? -t.amount : t.amount;
        if (!out) {
          count++;
          if (t.date.startsWith(ym)) paidThisMonth = true;
          if (!lastDate || t.date > lastDate) lastDate = t.date;
        }
      }
      // 노션 수식이 비어 있으면 가입일~만기일로 계산
      const months = p.months ?? (p.start && p.end ? monthsBetween(p.start, p.end) : null);
      const target = p.target ?? (p.payment ? (p.kind === "예금" ? p.payment : months ? p.payment * months : null) : null);
      return { ...p, months, target, saved, count, paidThisMonth, lastDate };
    });
    savings.sort((a, b) => Number(a.matured) - Number(b.matured) || (a.start || "").localeCompare(b.start || ""));

    const res: BalancesResponse = { accounts: out, savings };
    return res;
  });
}
