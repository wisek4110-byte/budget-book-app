"use client";
import { useMemo, useState } from "react";
import { api, idByName, today } from "@/lib/client";
import type { Meta, Tx, TxInput } from "@/lib/types";
import { useApp } from "./AppContext";
import Sheet, { AmountInput } from "./Sheet";

type Mode = "지출" | "수입" | "이체";
const LAST = "bb-last";
type Last = Partial<Record<Mode, { account?: string; category?: string; method?: string | null; to?: string }>>;
const loadLast = (): Last => {
  try {
    return JSON.parse(localStorage.getItem(LAST) || "{}");
  } catch {
    return {};
  }
};

function Chips({ options, value, onChange, multi }: { options: { id: string; name: string }[]; value: string[]; onChange: (v: string[]) => void; multi?: boolean }) {
  return (
    <div className="chips">
      {options.map((o) => {
        const on = value.includes(o.id);
        return (
          <button
            type="button"
            key={o.id}
            className={`chip ${on ? "on" : ""}`}
            onClick={() => onChange(multi ? (on ? value.filter((x) => x !== o.id) : [...value, o.id]) : on ? [] : [o.id])}
          >
            {o.name}
          </button>
        );
      })}
    </div>
  );
}

function categoriesFor(meta: Meta, typeName: string) {
  const tid = idByName(meta.types, typeName);
  const list = meta.categories.filter((c) => tid && c.typeIds.includes(tid));
  return list.length ? list : meta.categories;
}

// ───────────────────────── 새 거래 입력 ─────────────────────────
export function NewTxSheet({ onClose, initialDate }: { onClose: () => void; initialDate?: string }) {
  const { meta, settings, toast, bump } = useApp();
  const last = useMemo(loadLast, []);
  const [mode, setMode] = useState<Mode>("지출");
  const [amount, setAmount] = useState(0);
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(initialDate || today());
  const defaultAcc = idByName(meta.accounts, settings.defaultAccount || "") || meta.accounts[0]?.id || "";
  const [account, setAccount] = useState(last["지출"]?.account || defaultAcc);
  const [toAccount, setToAccount] = useState(last["이체"]?.to || "");
  const [cats, setCats] = useState<string[]>(last["지출"]?.category ? [last["지출"].category] : []);
  const [method, setMethod] = useState<string | null>(last["지출"]?.method ?? settings.defaultMethod ?? null);
  const [memo, setMemo] = useState("");
  const [fixed, setFixed] = useState(false);
  const [excluded, setExcluded] = useState(false);
  const [savings, setSavings] = useState("");
  const [busy, setBusy] = useState(false);

  const switchMode = (m: Mode) => {
    setMode(m);
    const l = last[m] || {};
    if (l.account) setAccount(l.account);
    if (m === "이체") {
      const split = idByName(meta.categories, "통장쪼개기");
      setCats(l.category ? [l.category] : split ? [split] : []);
      setMethod(null);
    } else {
      setCats(l.category ? [l.category] : []);
      setMethod(l.method ?? (m === "지출" ? settings.defaultMethod ?? null : null));
    }
  };

  const catOptions = mode === "이체" ? meta.categories : categoriesFor(meta, mode);
  const toAcc = meta.accounts.find((a) => a.id === toAccount);
  const toIsSavings = !!toAcc && (toAcc.kinds.some((k) => k.includes("적금") || k.includes("예금")) || /적금|예금/.test(toAcc.name));

  async function submit() {
    if (!amount) return toast("금액을 입력하세요", true);
    if (!account) return toast("계좌를 선택하세요", true);
    const t = (s: string) => idByName(meta.types, s);
    let entries: TxInput[];
    if (mode === "이체") {
      if (!toAccount || toAccount === account) return toast("받는 계좌를 선택하세요", true);
      const name = title.trim() || "계좌이체";
      const out = t("이체(출금)");
      const inn = t("이체(입금)");
      const sav = t("적금");
      entries = [
        { title: `${name} (출금)`, date, amount, typeIds: out ? [out] : [], categoryIds: cats, accountIds: [account], memo, excluded },
        {
          title: `${name} (입금)`, date, amount,
          typeIds: [...(toIsSavings && sav ? [sav] : []), ...(inn ? [inn] : [])],
          categoryIds: cats, accountIds: [toAccount], savingsIds: savings ? [savings] : [], memo, excluded,
        },
      ];
    } else {
      if (!title.trim()) return toast("내역을 입력하세요", true);
      const tid = t(mode);
      entries = [{ title: title.trim(), date, amount, typeIds: tid ? [tid] : [], categoryIds: cats, accountIds: [account], method, memo, fixed, excluded }];
    }
    setBusy(true);
    try {
      await api("/api/transactions", { method: "POST", body: JSON.stringify({ entries }) });
      localStorage.setItem(LAST, JSON.stringify({ ...loadLast(), [mode]: { account, category: cats[0], method, to: toAccount } }));
      toast("노션에 기록했어요 ✓");
      bump();
      onClose();
    } catch (e: any) {
      toast(e.message, true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet title="가계부 입력하기" onClose={onClose}>
      <div className="seg">
        {(["지출", "수입", "이체"] as Mode[]).map((m) => (
          <button key={m} className={mode === m ? "on" : ""} onClick={() => switchMode(m)}>{m}</button>
        ))}
      </div>
      <div className="field">
        <label>금액</label>
        <AmountInput value={amount} onChange={setAmount} autoFocus />
      </div>
      <div className="field">
        <label>내역{mode === "이체" && " (선택)"}</label>
        <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={mode === "이체" ? "계좌이체" : "예: (점심) 김치찌개"} />
      </div>
      <div className="row">
        <div className="field">
          <label>날짜</label>
          <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div className="field">
          <label>{mode === "이체" ? "보내는 계좌" : "거래계좌"}</label>
          <select className="input" value={account} onChange={(e) => setAccount(e.target.value)}>
            {meta.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </div>
      </div>
      {mode === "이체" && (
        <div className="row">
          <div className="field">
            <label>받는 계좌</label>
            <select className="input" value={toAccount} onChange={(e) => setToAccount(e.target.value)}>
              <option value="">선택</option>
              {meta.accounts.filter((a) => a.id !== account).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </div>
          {toIsSavings && meta.savings.length > 0 && (
            <div className="field">
              <label>예적금 상품</label>
              <select className="input" value={savings} onChange={(e) => setSavings(e.target.value)}>
                <option value="">선택 안 함</option>
                {meta.savings.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
          )}
        </div>
      )}
      <div className="field">
        <label>카테고리</label>
        <Chips options={catOptions} value={cats} onChange={setCats} />
      </div>
      {mode !== "이체" && (
        <div className="field">
          <label>결제방법</label>
          <Chips
            options={meta.methods.map((m) => ({ id: m, name: m }))}
            value={method ? [method] : []}
            onChange={(v) => setMethod(v[0] || null)}
          />
        </div>
      )}
      <div className="field">
        <label>메모</label>
        <input className="input" value={memo} onChange={(e) => setMemo(e.target.value)} placeholder="선택" />
      </div>
      <div className="row" style={{ marginBottom: 14 }}>
        {mode === "지출" && (
          <label className="check"><input type="checkbox" checked={fixed} onChange={(e) => setFixed(e.target.checked)} />고정지출</label>
        )}
        <label className="check"><input type="checkbox" checked={excluded} onChange={(e) => setExcluded(e.target.checked)} />통계 제외</label>
      </div>
      <button className="btn primary block" disabled={busy} onClick={submit}>{busy ? "기록 중…" : "노션에 기록"}</button>
    </Sheet>
  );
}

// ───────────────────────── 기존 거래 수정 ─────────────────────────
export function EditTxSheet({ tx, onClose }: { tx: Tx; onClose: () => void }) {
  const { meta, toast, bump } = useApp();
  const [f, setF] = useState({ ...tx });
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof Tx>(k: K, v: Tx[K]) => setF((p) => ({ ...p, [k]: v }));

  async function save() {
    setBusy(true);
    try {
      const body: Partial<TxInput> = {
        title: f.title, date: f.date, amount: f.amount, typeIds: f.typeIds, categoryIds: f.categoryIds,
        accountIds: f.accountIds, method: f.method, fixed: f.fixed, excluded: f.excluded, memo: f.memo,
        ...(meta.savings.length ? { savingsIds: f.savingsIds } : {}),
      };
      await api(`/api/transactions/${tx.id}`, { method: "PATCH", body: JSON.stringify(body) });
      toast("수정했어요 ✓");
      bump();
      onClose();
    } catch (e: any) {
      toast(e.message, true);
    } finally {
      setBusy(false);
    }
  }
  async function remove() {
    if (!confirm(`'${tx.title}' 거래를 삭제할까요? (노션 휴지통으로 이동)`)) return;
    setBusy(true);
    try {
      await api(`/api/transactions/${tx.id}`, { method: "DELETE" });
      toast("삭제했어요");
      bump();
      onClose();
    } catch (e: any) {
      toast(e.message, true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet title="거래 수정" onClose={onClose}>
      <div className="field">
        <label>금액</label>
        <AmountInput value={f.amount} onChange={(v) => set("amount", v)} />
      </div>
      <div className="field">
        <label>내역</label>
        <input className="input" value={f.title} onChange={(e) => set("title", e.target.value)} />
      </div>
      <div className="row">
        <div className="field">
          <label>날짜</label>
          <input className="input" type="date" value={f.date} onChange={(e) => set("date", e.target.value)} />
        </div>
        <div className="field">
          <label>거래계좌</label>
          <select className="input" value={f.accountIds[0] || ""} onChange={(e) => set("accountIds", e.target.value ? [e.target.value] : [])}>
            <option value="">없음</option>
            {meta.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </div>
      </div>
      <div className="field">
        <label>구분</label>
        <Chips options={meta.types} value={f.typeIds} onChange={(v) => set("typeIds", v)} multi />
      </div>
      <div className="field">
        <label>카테고리</label>
        <Chips options={meta.categories} value={f.categoryIds} onChange={(v) => set("categoryIds", v)} multi />
      </div>
      <div className="field">
        <label>결제방법</label>
        <Chips options={meta.methods.map((m) => ({ id: m, name: m }))} value={f.method ? [f.method] : []} onChange={(v) => set("method", v[0] || null)} />
      </div>
      {meta.savings.length > 0 && (
        <div className="field">
          <label>예적금관리</label>
          <Chips options={meta.savings} value={f.savingsIds} onChange={(v) => set("savingsIds", v)} />
        </div>
      )}
      <div className="field">
        <label>메모</label>
        <input className="input" value={f.memo} onChange={(e) => set("memo", e.target.value)} />
      </div>
      <div className="row" style={{ marginBottom: 14 }}>
        <label className="check"><input type="checkbox" checked={f.fixed} onChange={(e) => set("fixed", e.target.checked)} />고정지출</label>
        <label className="check"><input type="checkbox" checked={f.excluded} onChange={(e) => set("excluded", e.target.checked)} />통계 제외</label>
      </div>
      <div className="row">
        <button className="btn danger" disabled={busy} onClick={remove}>삭제</button>
        <button className="btn primary" style={{ flex: 2 }} disabled={busy} onClick={save}>{busy ? "저장 중…" : "저장"}</button>
      </div>
      {tx.url && (
        <p className="faint" style={{ textAlign: "center", marginTop: 12 }}>
          <a href={tx.url} target="_blank" rel="noreferrer" style={{ color: "inherit" }}>노션에서 열기 ↗</a>
        </p>
      )}
    </Sheet>
  );
}
