"use client";
import { useEffect, useId, useMemo, useState } from "react";
import { fillTemplate, resolveAction } from "@/lib/actions";
import { api, dateLabel, isSpend, kindOf, monthRange, num, today, won } from "@/lib/client";
import type { QuickAction, Tx } from "@/lib/types";
import { useApp } from "./AppContext";
import Icon from "./Icon";
import PhotoPicker, { type LocalPhoto } from "./PhotoPicker";
import Sheet, { AmountInput, FieldError, Skeleton } from "./Sheet";
import TxRow from "./TxRow";

export default function Home() {
  const { meta, settings, version, newTx, toast, record } = useApp();
  const [txs, setTxs] = useState<Tx[] | null>(null);
  const [active, setActive] = useState<QuickAction | null>(null);
  const [closed, setClosed] = useState<Record<string, boolean>>({});
  const [pending, setPending] = useState<string | null>(null);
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
    if (errors.length) return toast(`설정 확인 필요: ${errors.join(", ")}`, true);
    setPending(a.id);
    await record(inputs, fillTemplate(a.label, t));
    setPending(null);
  }

  return (
    <div className="page">
      <section className="card hero" aria-labelledby="today-label">
        <div className="hero-label" id="today-label">오늘의 지출 · {dateLabel(t)}</div>
        <div className="hero-num" aria-live="polite">{stats ? won(stats.today) : <span className="skel" style={{ display: "inline-block", width: 160, height: 34, opacity: 0.4 }} />}</div>
        {stats && stats.today !== stats.todayVar && <div className="faint">고정지출 빼면 {won(stats.todayVar)}</div>}
        <div className="stat-row">
          <div className="stat"><div className="faint">이번 달 지출</div><div className="v">{stats ? won(stats.month) : "–"}</div></div>
          <div className="stat"><div className="faint">이번 달 수입</div><div className="v">{stats ? won(stats.income) : "–"}</div></div>
        </div>
      </section>

      <button className="btn primary block lg" onClick={newTx}><Icon name="plus" size={20} stroke={2.4} />가계부 입력하기</button>

      <section className="card" aria-labelledby="quick-title">
        <h2 id="quick-title">퀵버튼 <small>누르면 노션에 바로 기록</small></h2>
        {groups.map((g) => {
          const open = !closed[g.name];
          const panelId = `qg-${g.name}`;
          return (
            <div className="group" key={g.name}>
              <button className="group-head" aria-expanded={open} aria-controls={panelId} onClick={() => toggle(g.name)}>
                <span>{g.name}<span className="count">{g.actions.length}</span></span>
                <Icon name="down" size={18} />
              </button>
              {open && (
                <div className="quick-grid" id={panelId} style={{ marginBottom: 8 }}>
                  {g.actions.map((a) => {
                    const label = fillTemplate(a.label, t);
                    const instant = !!(a.instant && a.amount);
                    return (
                      <button
                        key={a.id}
                        className="quick"
                        disabled={pending === a.id}
                        aria-label={`${label}, ${a.amount ? `${num(a.amount)}원` : "금액 입력"}${instant ? ", 바로 기록" : ""}`}
                        onClick={() => (instant ? runInstant(a) : setActive(a))}
                      >
                        <span className="ql">{label}</span>
                        <span className="qa">
                          {pending === a.id ? <span className="spinner-sm" style={{ width: 12, height: 12, border: "2px solid currentColor", borderRightColor: "transparent", borderRadius: "50%" }} /> : null}
                          {a.amount ? `${num(a.amount)}원` : "금액 입력"}
                          {instant && <Icon name="zap" size={13} />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
        {!groups.length && <div className="empty">아직 퀵버튼이 없어요<br /><span className="faint">오른쪽 위 설정에서 추가할 수 있어요</span></div>}
      </section>

      <section className="card" aria-labelledby="today-list">
        <h2 id="today-list">오늘 기록 <small>{stats ? `${stats.list.length}건` : ""}</small></h2>
        {!stats ? <Skeleton rows={3} /> : stats.list.length ? (
          <div className="tx-list">{stats.list.map((x) => <TxRow key={x.id} tx={x} />)}</div>
        ) : (
          <div className="empty">
            아직 오늘 기록이 없어요
            <div><button className="btn small" onClick={newTx}><Icon name="plus" size={16} />첫 기록 남기기</button></div>
          </div>
        )}
      </section>

      {active && <QuickSheet action={active} onClose={() => setActive(null)} />}
    </div>
  );
}

function QuickSheet({ action, onClose }: { action: QuickAction; onClose: () => void }) {
  const { meta, record } = useApp();
  const uid = useId();
  const [date, setDate] = useState(today());
  const [amount, setAmount] = useState(action.amount || 0);
  const [titles, setTitles] = useState(action.entries.map((e) => fillTemplate(e.title, today())));
  const [memo, setMemo] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [photos, setPhotos] = useState<LocalPhoto[]>([]);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const usesShared = action.entries.some((e) => e.amount == null);

  async function submit() {
    const e: Record<string, string> = {};
    if (usesShared && !amount) e.amount = "금액을 입력하세요";
    titles.forEach((s, i) => { if (!s.trim()) e[`t${i}`] = "내역을 입력하세요"; });
    const { inputs, errors } = resolveAction(action, meta, { date, amount, titles: titles.map((s) => s.trim()), memo });
    if (errors.length) e.config = `설정 확인 필요: ${errors.join(", ")}`;
    setErrs(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    const ok = await record(inputs, fillTemplate(action.label, date), { photos: photos.map((p) => p.blob), onProgress: setProgress });
    setBusy(false);
    setProgress("");
    if (ok) onClose();
  }

  return (
    <Sheet title={fillTemplate(action.label, date)} onClose={onClose}>
      {usesShared && (
        <div className="field">
          <label htmlFor={`${uid}-amt`}>금액</label>
          <AmountInput id={`${uid}-amt`} value={amount} onChange={(v) => { setAmount(v); setErrs((p) => ({ ...p, amount: "" })); }} autoFocus={!action.amount} invalid={!!errs.amount} describedBy={`${uid}-amt-err`} />
          <FieldError id={`${uid}-amt-err`} msg={errs.amount} />
        </div>
      )}
      <div className="field">
        <label htmlFor={`${uid}-date`}>날짜</label>
        <input
          id={`${uid}-date`}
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
          <label className="faint" htmlFor={`${uid}-t${i}`} style={{ display: "block", marginBottom: 6 }}>
            {e.types.join("+")} · {e.account} · {e.categories.join(", ")}
            {e.amount != null && ` · ${won(e.amount)}`}
            {e.fixed && <span className="badge">고정</span>}
          </label>
          <input
            id={`${uid}-t${i}`}
            className="input"
            value={titles[i]}
            aria-invalid={!!errs[`t${i}`] || undefined}
            aria-describedby={`${uid}-t${i}-err`}
            onChange={(ev) => setTitles(titles.map((s, j) => (j === i ? ev.target.value : s)))}
          />
          <FieldError id={`${uid}-t${i}-err`} msg={errs[`t${i}`]} />
        </div>
      ))}
      <div className="field">
        <label htmlFor={`${uid}-memo`}>메모 <span className="faint">(선택)</span></label>
        <input id={`${uid}-memo`} className="input" value={memo} onChange={(e) => setMemo(e.target.value)} />
      </div>
      <PhotoPicker photos={photos} onChange={setPhotos} />
      <FieldError id={`${uid}-cfg`} msg={errs.config} />
      <div className="form-actions">
        <button className="btn primary block lg" disabled={busy} onClick={submit}>
          {busy ? <><span className="spinner-sm" />{progress || "기록 중…"}</> : photos.length ? `노션에 기록 · 사진 ${photos.length}장` : "노션에 기록"}
        </button>
      </div>
    </Sheet>
  );
}
