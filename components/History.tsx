"use client";
import { useEffect, useMemo, useState } from "react";
import { addMonths, api, dateLabel, isSpend, kindOf, monthRange, num, won } from "@/lib/client";
import type { Tx } from "@/lib/types";
import { useApp } from "./AppContext";
import Icon from "./Icon";
import { Skeleton } from "./Sheet";
import TxRow from "./TxRow";

type KindFilter = "all" | "expense" | "income" | "transfer";

export default function History() {
  const { meta, version, toast } = useApp();
  const now = new Date();
  const [ym, setYm] = useState({ year: now.getFullYear(), month0: now.getMonth() });
  const [txs, setTxs] = useState<Tx[] | null>(null);
  const [kind, setKind] = useState<KindFilter>("all");
  const [cat, setCat] = useState("");
  const [acc, setAcc] = useState("");
  const [q, setQ] = useState("");

  useEffect(() => {
    setTxs(null);
    const { from, to } = monthRange(ym.year, ym.month0);
    api<Tx[]>(`/api/transactions?from=${from}&to=${to}`)
      .then(setTxs)
      .catch((e) => toast(e.message, true));
  }, [ym, version, toast]);

  const filtered = useMemo(() => {
    if (!txs) return [];
    const ql = q.trim().toLowerCase();
    return txs.filter(
      (t) =>
        (kind === "all" || kindOf(t, meta) === kind) &&
        (!cat || t.categoryIds.includes(cat)) &&
        (!acc || t.accountIds.includes(acc)) &&
        (!ql || t.title.toLowerCase().includes(ql) || t.memo.toLowerCase().includes(ql))
    );
  }, [txs, kind, cat, acc, q, meta]);

  const byDay = useMemo(() => {
    const m = new Map<string, Tx[]>();
    for (const t of filtered) m.set(t.date, [...(m.get(t.date) || []), t]);
    return [...m.entries()];
  }, [filtered]);

  const totals = useMemo(() => {
    const s = { expense: 0, income: 0 };
    for (const t of filtered) {
      if (t.excluded) continue;
      const k = kindOf(t, meta);
      if (k === "expense") s.expense += t.amount;
      if (k === "income") s.income += t.amount;
    }
    return s;
  }, [filtered, meta]);

  const move = (d: number) => setYm(addMonths(ym.year, ym.month0, d));
  const isNow = ym.year === now.getFullYear() && ym.month0 === now.getMonth();
  const filtering = kind !== "all" || !!cat || !!acc || !!q.trim();
  const reset = () => { setKind("all"); setCat(""); setAcc(""); setQ(""); };

  return (
    <div className="page">
      <MonthNav ym={ym} isNow={isNow} onMove={move} onToday={() => setYm({ year: now.getFullYear(), month0: now.getMonth() })} />

      <div className="card">
        <div className="stat-row" style={{ marginTop: 0 }}>
          <div className="stat"><div className="faint">지출</div><div className="v amt expense">{won(totals.expense)}</div></div>
          <div className="stat"><div className="faint">수입</div><div className="v amt income">{won(totals.income)}</div></div>
        </div>
        <div className="seg" role="group" aria-label="거래 종류 필터" style={{ marginTop: 12, marginBottom: 10 }}>
          {([["all", "전체"], ["expense", "지출"], ["income", "수입"], ["transfer", "이체"]] as [KindFilter, string][]).map(([k, l]) => (
            <button key={k} aria-pressed={kind === k} onClick={() => setKind(k)}>{l}</button>
          ))}
        </div>
        <div className="row">
          <select className="input" value={cat} onChange={(e) => setCat(e.target.value)} aria-label="카테고리">
            <option value="">모든 카테고리</option>
            {meta.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <select className="input" value={acc} onChange={(e) => setAcc(e.target.value)} aria-label="계좌">
            <option value="">모든 계좌</option>
            {meta.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </div>
        <div className="input-wrap" style={{ marginTop: 8 }}>
          <span className="prefix-icon"><Icon name="search" size={18} /></span>
          <input className="input with-icon" type="search" enterKeyHint="search" aria-label="내역·메모 검색" placeholder="내역·메모 검색" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {filtering && txs && (
          <div className="row" style={{ justifyContent: "space-between", alignItems: "center", marginTop: 8 }} aria-live="polite">
            <span className="faint">{filtered.length}건 / 전체 {txs.length}건</span>
            <button className="btn small" onClick={reset}>필터 초기화</button>
          </div>
        )}
      </div>

      <div className="card" style={{ paddingTop: 4 }}>
        {!txs ? <Skeleton rows={6} /> : byDay.length === 0 ? <div className="empty">{filtering ? "조건에 맞는 기록이 없어요" : "이 달에는 기록이 없어요"}</div> : byDay.map(([day, list]) => {
          const spent = list.filter((t) => isSpend(t, meta) && !t.excluded).reduce((s, t) => s + t.amount, 0);
          return (
            <div key={day}>
              <h3 className="day-head"><span>{dateLabel(day)}</span><span>{spent ? <><span className="sr-only">지출 </span>-{num(spent)}</> : ""}</span></h3>
              <div className="tx-list">{list.map((t) => <TxRow key={t.id} tx={t} />)}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function MonthNav({ ym, isNow, onMove, onToday }: { ym: { year: number; month0: number }; isNow: boolean; onMove: (d: number) => void; onToday: () => void }) {
  return (
    <div className="month-nav">
      <button onClick={() => onMove(-1)} aria-label="이전 달"><Icon name="left" /></button>
      <div className="label">
        <span aria-live="polite">{ym.year}년 {ym.month0 + 1}월</span>
        {!isNow && <button className="small-link" onClick={onToday}>이번 달로</button>}
      </div>
      <button onClick={() => onMove(1)} aria-label="다음 달"><Icon name="right" /></button>
    </div>
  );
}
