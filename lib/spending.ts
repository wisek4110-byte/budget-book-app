// 지출 그래프 계산 (앱 '지출 그래프' 탭과 노션 임베드 위젯이 같이 씀 → 숫자·색이 항상 같음)
import type { Meta, Tx } from "./types";

export type SpendRow = { date: string; amount: number; category: string; fixed: boolean };
export type YM = { year: number; month0: number };

export const SLOTS = ["var(--s1)", "var(--s2)", "var(--s3)", "var(--s4)", "var(--s5)", "var(--s6)", "var(--s7)"];
export const OTHER = "기타";
export const OTHER_COLOR = "var(--sother)";
const MAX_SERIES = SLOTS.length; // 그 이상은 '기타'로 묶음

export function addMonth(ym: YM, d: number): YM {
  const t = new Date(ym.year, ym.month0 + d, 1);
  return { year: t.getFullYear(), month0: t.getMonth() };
}
export const ymKey = (m: YM) => `${m.year}-${String(m.month0 + 1).padStart(2, "0")}`;
export const last3 = (ym: YM): YM[] => [-2, -1, 0].map((d) => addMonth(ym, d));
export function rangeOf(months: YM[]) {
  const a = months[0], b = months[months.length - 1];
  const end = new Date(b.year, b.month0 + 1, 0);
  return { from: `${ymKey(a)}-01`, to: `${ymKey(b)}-${String(end.getDate()).padStart(2, "0")}` };
}

// 거래 → 지출 행 (지출 구분이고 '통계 제외'가 아닌 것만)
export function toSpendRows(txs: Tx[], meta: Meta): SpendRow[] {
  const typeName = new Map(meta.types.map((t) => [t.id, t.name]));
  const catName = new Map(meta.categories.map((c) => [c.id, c.name]));
  return txs
    .filter((t) => !t.excluded && t.typeIds.some((id) => (typeName.get(id) || "").includes("지출")))
    .map((t) => ({
      date: t.date,
      amount: t.amount,
      category: (t.categoryIds[0] && catName.get(t.categoryIds[0])) || "미분류",
      fixed: t.fixed,
    }));
}

export type SpendModel = ReturnType<typeof buildSpending>;

export function buildSpending(rows: SpendRow[], months: YM[], withFixed: boolean) {
  const spend = rows.filter((r) => withFixed || !r.fixed);
  const mKeys = months.map(ymKey);

  // 3개월 합계 상위 범주에 색을 고정 배정 → 두 차트에서 같은 범주는 같은 색
  const totals = new Map<string, number>();
  for (const r of spend) if (mKeys.includes(r.date.slice(0, 7))) totals.set(r.category, (totals.get(r.category) || 0) + r.amount);
  const ranked = [...totals.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => k);
  const top = ranked.length > MAX_SERIES ? ranked.slice(0, MAX_SERIES - 1) : ranked;
  const color = new Map(top.map((c, i) => [c, SLOTS[i]]));
  const series = [...top, ...(ranked.length > top.length ? [OTHER] : [])];
  color.set(OTHER, OTHER_COLOR);
  const bucket = (c: string) => (color.has(c) && c !== OTHER ? c : OTHER);

  const byMonth = mKeys.map((k, i) => {
    const row: Record<string, number | string> = { key: k, label: `${months[i].month0 + 1}월` };
    let total = 0;
    for (const s of series) row[s] = 0;
    for (const r of spend) {
      if (r.date.slice(0, 7) !== k) continue;
      row[bucket(r.category)] = (row[bucket(r.category)] as number) + r.amount;
      total += r.amount;
    }
    row.total = total;
    return row;
  });

  const cur = byMonth[byMonth.length - 1];
  const pie = series
    .map((s) => ({ name: s, value: cur[s] as number, fill: color.get(s)! }))
    .filter((d) => d.value > 0)
    .sort((a, b) => (a.name === OTHER ? 1 : b.name === OTHER ? -1 : b.value - a.value));

  const otherDetail = [...totals.keys()].filter((c) => bucket(c) === OTHER);
  return { byMonth, series, color, pie, curTotal: cur.total as number, otherDetail };
}
