"use client";
import { idByName } from "./client";
import type { ActionEntry, Meta, QuickAction, TxInput } from "./types";

export function fillTemplate(s: string, date: string) {
  const [y, m] = date.split("-");
  return s.replace(/\{M\}/g, String(Number(m))).replace(/\{YYYY\}/g, y);
}

// 퀵버튼 → 노션에 쓸 입력값. 이름을 ID로 바꾸지 못하면 에러 목록을 반환.
export function resolveAction(
  action: QuickAction,
  meta: Meta,
  opts: { date: string; amount: number; titles?: string[]; memo?: string }
): { inputs: TxInput[]; errors: string[] } {
  const errors: string[] = [];
  const inputs = action.entries.map((e: ActionEntry, i) => {
    const typeIds = e.types.map((n) => idByName(meta.types, n) || (errors.push(`구분 '${n}' 없음`), "")).filter(Boolean);
    const categoryIds = e.categories
      .map((n) => idByName(meta.categories, n) || (errors.push(`카테고리 '${n}' 없음`), ""))
      .filter(Boolean);
    const acc = idByName(meta.accounts, e.account);
    if (!acc) errors.push(`계좌 '${e.account}' 없음`);
    let savingsIds: string[] = [];
    if (e.savings) {
      const s = idByName(meta.savings, e.savings);
      if (s) savingsIds = [s];
      else errors.push(`예적금 '${e.savings}' 없음`);
    }
    return {
      title: opts.titles?.[i] ?? fillTemplate(e.title, opts.date),
      date: opts.date,
      amount: e.amount ?? opts.amount,
      typeIds,
      categoryIds,
      accountIds: acc ? [acc] : [],
      savingsIds,
      method: e.method || null,
      fixed: !!e.fixed,
      excluded: !!e.excluded,
      memo: [e.memo, opts.memo].filter(Boolean).join(" "),
    } as TxInput;
  });
  return { inputs, errors };
}
