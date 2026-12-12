"use client";
import { useEffect, useMemo, useState } from "react";
import { fillTemplate, resolveAction } from "@/lib/actions";
import { api, dateLabel, isSpend, kindOf, monthRange, num, today, won } from "@/lib/client";
import type { QuickAction, Tx } from "@/lib/types";
import { useApp } from "./AppContext";
import Sheet, { AmountInput } from "./Sheet";
import TxRow from "./TxRow";

export default function Home() {
  const { meta, settings, version, newTx, toast, bump } = useApp();
  const [txs, setTxs] = useState<Tx[] | null>(null);
  const [active, setActive] = useState<QuickAction | null>(null);
  const [closed, setClosed] = useState<Record<string, boolean>>({});
  const t = today();

  useEffect(() => {
    try {
      setClosed(JSON.parse(localStorage.getItem("bb-closed") || "{}"));
    } catch {}
  }, []);
  const toggle = (g: string) => {
    const next = { ...closed, [g]: !closed[g] };
    setClosed(next);
    localStorage.setItem("bb-closed", JSON.stringify(next));
  };

  useEffect(() => {
    const d = new Date();
    const { from } = monthRange(d.getFullYear(), d.getMonth());
    api<Tx[]>(`/api/transactions?from=${from}&to=${t}`)
      .then(setTxs)
      .catch((e) => toast(e.message, true));
  }, [version, t, toast]);

  const stats = useMemo(() => {
    if (!txs) return null;
    const spendToday = txs.filter((x) => x.date === t && isSpend(x, meta) && !x.excluded);
    const sum = (xs: Tx[]) => xs.reduce((s, x) => s + x.amount, 0);
    return {
      today: sum(spendToday),
      todayVar: sum(spendToday.filter((x) => !x.fixed)),
      month: sum(txs.filter((x) => isSpend(x, meta) && !x.excluded)),
      income: sum(txs.filter((x) => kindOf(x, meta) === "income" && !x.excluded)),
      list: txs.filter((x) => x.date === t),
    };
  }, [txs, meta, t]);

  const groups = useMemo(() => {
    const order = [...settings.groups];
    for (const a of settings.actions) if (!order.includes(a.group)) order.push(a.group);
    return order.map((g) => ({ name: g, actions: settings.actions.filter((a) => a.group === g) })).filter((g) => g.actions.length);
  }, [settings]);

  async function runInstant(a: QuickAction) {
    const { inputs, errors } = resolveAction(a, meta, { date: t, amount: a.amount || 0 });
    if (errors.length) return toast(errors.join(", "), true);
    try {
      await api("/api/transactions", { method: "POST", body: JSON.stringify({ entries: inputs }) });
      toast(`${fillTemplate(a.label, t)} 기록 ✓`);
      bump();
    } catch (e: any) {
      toast(e.message, true);
    }
  }

  return (
    <div className="page">
      <div className="card">
        <div className="hero-label">오늘의 지출 · {dateLabel(t)}</div>
        <div className="hero-num">{stats ? won(stats.today) : "…"}</div>
        {stats && stats.today !== stats.todayVar && <div className="faint">고정지출 제외 {won(stats.todayVar)}</div>}
        <div className="stat-row">
          <div className="stat"><div className="faint">이번 달 지출</div><div className="v">{stats ? won(stats.month) : "…"}</div></div>
          <div className="stat"><div className="faint">이번 달 수입</div><div className="v">{stats ? won(stats.income) : "…"}</div></div>
        </div>
      </div>

      <button className="btn primary block" style={{ padding: 14, fontSize: 16 }} onClick={newTx}>＋ 가계부 입력하기</button>

      <div className="card">
        <h2>퀵버튼 <small>누르면 노션에 바로 기록</small></h2>
        {groups.map((g) => (
          <div className="group" key={g.name}>
            <button className="group-head" onClick={() => toggle(g.name)}>
              <span>{g.name}</span>
              <span>{closed[g.name] ? "▸" : "▾"}</span>
            </button>
            {!closed[g.name] && (
              <div className="quick-grid">
                {g.actions.map((a) => (
                  <button
                    key={a.id}
                    className="quick"
                    onClick={() => (a.instant && a.amount ? runInstant(a) : setActive(a))}
                  >
                    <span className="ql">{fillTemplate(a.label, t)}</span>
                    <span className="qa">{a.amount ? `${num(a.amount)}원` : "금액 입력"}{a.instant && a.amount ? " ⚡" : ""}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
        {!groups.length && <div className="empty">설정(⚙️)에서 퀵버튼을 추가하세요</div>}
      </div>

      <div className="card">
        <h2>오늘 기록 <small>{stats ? `${stats.list.length}건` : ""}</small></h2>
        {!stats ? <div className="spinner" /> : stats.list.length ? (
          <div className="tx-list">{stats.list.map((x) => <TxRow key={x.id} tx={x} />)}</div>
        ) : <div className="empty">아직 오늘 기록이 없어요</div>}
      </div>

      {active && <QuickSheet action={active} onClose={() => setActive(null)} />}
    </div>
  );
}

function QuickSheet({ action, onClose }: { action: QuickAction; onClose: () => void }) {
  const { meta, toast, bump } = useApp();
  const [date, setDate] = useState(today());
  const [amount, setAmount] = useState(action.amount || 0);
  const [titles, setTitles] = useState(action.entries.map((e) => fillTemplate(e.title, today())));
  const [memo, setMemo] = useState("");
  const [busy, setBusy] = useState(false);
  const usesShared = action.entries.some((e) => e.amount == null);

  async function submit() {
    if (usesShared && !amount) return toast("금액을 입력하세요", true);
    if (titles.some((s) => !s.trim())) return toast("내역을 입력하세요", true);
    const { inputs, errors } = resolveAction(action, meta, { date, amount, titles: titles.map((s) => s.trim()), memo });
    if (errors.length) return toast(`설정 확인 필요: ${errors.join(", ")}`, true);
    setBusy(true);
    try {
      await api("/api/transactions", { method: "POST", body: JSON.stringify({ entries: inputs }) });
      toast(`${fillTemplate(action.label, date)} 기록 ✓`);
      bump();
      onClose();
    } catch (e: any) {
      toast(e.message, true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet title={fillTemplate(action.label, date)} onClose={onClose}>
      {usesShared && (
        <div className="field">
          <label>금액</label>
          <AmountInput value={amount} onChange={setAmount} autoFocus={!action.amount} />
        </div>
      )}
      <div className="field">
        <label>날짜</label>
        <input
          className="input"
          type="date"
          value={date}
          onChange={(e) => {
            setDate(e.target.value);
            setTitles(action.entries.map((en) => fillTemplate(en.title, e.target.value)));
          }}
        />
      </div>
      {action.entries.map((e, i) => (
        <div className="entry-box" key={i}>
          <div className="faint" style={{ marginBottom: 6 }}>
            {e.types.join("+")} · {e.account} · {e.categories.join(", ")}
            {e.amount != null && ` · ${won(e.amount)}`}
            {e.fixed && <span className="badge">고정</span>}
          </div>
          <input className="input" value={titles[i]} onChange={(ev) => setTitles(titles.map((s, j) => (j === i ? ev.target.value : s)))} />
        </div>
      ))}
      <div className="field">
        <label>메모</label>
        <input className="input" value={memo} onChange={(e) => setMemo(e.target.value)} placeholder="선택" />
      </div>
      <button className="btn primary block" disabled={busy} onClick={submit}>{busy ? "기록 중…" : "노션에 기록"}</button>
    </Sheet>
  );
}
