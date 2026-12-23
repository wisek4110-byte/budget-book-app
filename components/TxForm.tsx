"use client";
import { useEffect, useId, useMemo, useState } from "react";
import { fillTemplate } from "@/lib/actions";
import { api, idByName, monthRange, num, photoName, today, uploadPhoto } from "@/lib/client";
import type { Meta, Photo, QuickAction, Tx, TxInput } from "@/lib/types";
import { useApp } from "./AppContext";
import Icon from "./Icon";
import PhotoPicker, { type LocalPhoto } from "./PhotoPicker";
import Sheet, { AmountInput, FieldError } from "./Sheet";

type Mode = "지출" | "수입" | "이체";
// 불러온 고정지출 (기록할 때 고정지출·통계 제외 값을 그대로 씀)
type Preset = { label: string; titleTpl: string; fixed: boolean; excluded: boolean; recorded: string | null };

export function Chips({ options, value, onChange, multi, labelledBy }: { options: { id: string; name: string }[]; value: string[]; onChange: (v: string[]) => void; multi?: boolean; labelledBy?: string }) {
  return (
    <div className="chips" role="group" aria-labelledby={labelledBy}>
      {options.map((o) => {
        const on = value.includes(o.id);
        return (
          <button
            type="button"
            key={o.id}
            className="chip"
            aria-pressed={on}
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
  const { meta, settings, record } = useApp();
  const uid = useId();
  // 계좌·카테고리·거래방법은 매번 비워서 시작 (지난 선택을 기억하지 않음)
  const [mode, setMode] = useState<Mode>("지출");
  const [amount, setAmount] = useState(0);
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(initialDate || today());
  const [account, setAccount] = useState("");
  const [toAccount, setToAccount] = useState("");
  const [cats, setCats] = useState<string[]>([]);
  const [method, setMethod] = useState<string | null>(null);
  const [memo, setMemo] = useState("");
  const [preset, setPreset] = useState<Preset | null>(null);
  const [picking, setPicking] = useState(false);
  const [savings, setSavings] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [photos, setPhotos] = useState<LocalPhoto[]>([]);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const clearErr = (k: string) => errs[k] && setErrs((p) => ({ ...p, [k]: "" }));
  const fixedActions = useMemo(() => fixedActionsOf(settings.actions), [settings.actions]);

  useEffect(() => {
    try { localStorage.removeItem("bb-last"); } catch {} // 예전 '지난 선택 기억' 값 정리
  }, []);

  const optionsFor = (m: Mode) => (m === "이체" ? meta.categories : categoriesFor(meta, m));
  const switchMode = (m: Mode) => {
    setMode(m);
    setErrs({});
    const opts = optionsFor(m);
    setCats((c) => c.filter((id) => opts.some((o) => o.id === id)));
    if (m === "이체") {
      setMethod(null);
      setPreset(null);
    }
  };

  // 고정지출 불러오기 → 입력 칸 채우기
  const applyFixed = (a: QuickAction, recorded: string | null) => {
    const e = a.entries[0];
    const m: Mode = e.types.includes("수입") ? "수입" : "지출";
    const acc = idByName(meta.accounts, e.account) || "";
    const amt = e.amount ?? a.amount ?? 0;
    setMode(m);
    setAmount(amt);
    setTitle(fillTemplate(e.title, date));
    setAccount(acc);
    setCats(e.categories.map((n) => idByName(meta.categories, n)).filter((x): x is string => !!x));
    setMethod(e.method || null);
    setMemo(e.memo || "");
    setPreset({ label: fillTemplate(a.label, date), titleTpl: e.title, fixed: !!e.fixed, excluded: !!e.excluded, recorded });
    setErrs(acc ? {} : { account: `'${e.account}' 계좌를 찾을 수 없어요. 직접 골라 주세요` });
    setPicking(false);
    // 금액이 정해져 있지 않으면(공과금 등) 금액 칸으로, 다 채워졌으면 기록 버튼으로 (키보드가 뜨지 않게)
    requestAnimationFrame(() => document.getElementById(`${uid}-${!acc ? "account" : amt ? "submit" : "amount"}`)?.focus());
  };
  const clearPreset = () => {
    setPreset(null);
    setAmount(0);
    setTitle("");
    setAccount("");
    setCats([]);
    setMethod(null);
    setMemo("");
    setErrs({});
  };
  const changeDate = (d: string) => {
    // 불러온 내역의 {M}월 같은 글자는 날짜를 바꾸면 따라 바뀜
    if (preset && d && title === fillTemplate(preset.titleTpl, date)) setTitle(fillTemplate(preset.titleTpl, d));
    setDate(d);
  };

  const catOptions = optionsFor(mode);
  const toAcc = meta.accounts.find((a) => a.id === toAccount);
  const toIsSavings = !!toAcc && (toAcc.kinds.some((k) => k.includes("적금") || k.includes("예금")) || /적금|예금/.test(toAcc.name));

  async function submit() {
    const e: Record<string, string> = {};
    if (!amount) e.amount = "금액을 입력하세요";
    if (!account) e.account = "계좌를 선택하세요";
    if (mode === "이체" && (!toAccount || toAccount === account)) e.to = "받는 계좌를 선택하세요";
    if (mode !== "이체" && !title.trim()) e.title = "내역을 입력하세요";
    setErrs(e);
    if (Object.keys(e).length) {
      document.getElementById(`${uid}-${Object.keys(e)[0]}`)?.focus();
      return;
    }
    const t = (s: string) => idByName(meta.types, s);
    let entries: TxInput[];
    if (mode === "이체") {
      const name = title.trim() || "계좌이체";
      const out = t("이체(출금)");
      const inn = t("이체(입금)");
      const sav = t("적금");
      entries = [
        { title: `${name} (출금)`, date, amount, typeIds: out ? [out] : [], categoryIds: cats, accountIds: [account], memo },
        {
          title: `${name} (입금)`, date, amount,
          typeIds: [...(toIsSavings && sav ? [sav] : []), ...(inn ? [inn] : [])],
          categoryIds: cats, accountIds: [toAccount], savingsIds: savings ? [savings] : [], memo,
        },
      ];
    } else {
      const tid = t(mode);
      entries = [{ title: title.trim(), date, amount, typeIds: tid ? [tid] : [], categoryIds: cats, accountIds: [account], method, memo, fixed: !!preset?.fixed, excluded: !!preset?.excluded }];
    }
    setBusy(true);
    const ok = await record(entries, mode === "이체" ? "이체" : title.trim(), { photos: photos.map((p) => p.blob), onProgress: setProgress });
    setBusy(false);
    setProgress("");
    if (ok) onClose();
  }

  return (
    <Sheet title="가계부 입력하기" onClose={onClose}>
      <div className="seg kinds" role="group" aria-label="거래 종류">
        {(["지출", "수입", "이체"] as Mode[]).map((m) => (
          <button key={m} data-kind={m} aria-pressed={mode === m} onClick={() => switchMode(m)}>{m}</button>
        ))}
      </div>
      {preset ? (
        <div className="preset" role="status">
          <Icon name="repeat" size={18} />
          <span className="preset-text">
            <b>{preset.label}</b>
            <span className="preset-sub">{preset.fixed ? "고정지출로 기록돼요" : "불러왔어요"}</span>
            {preset.recorded && <span className="preset-warn">{preset.recorded.slice(5).replace("-", "/")}에 이미 기록했어요</span>}
          </span>
          <button className="icon-btn" aria-label="불러온 내용 지우기" onClick={clearPreset}><Icon name="x" size={18} /></button>
        </div>
      ) : (
        fixedActions.length > 0 && (
          <button className="btn block fixed-open" onClick={() => setPicking(true)} aria-haspopup="dialog">
            <Icon name="repeat" size={18} />고정지출 불러오기<span className="count">{fixedActions.length}</span>
          </button>
        )
      )}
      <div className="field">
        <label htmlFor={`${uid}-amount`}>금액</label>
        <AmountInput id={`${uid}-amount`} value={amount} onChange={(v) => { setAmount(v); clearErr("amount"); }} autoFocus invalid={!!errs.amount} describedBy={`${uid}-amount-err`} />
        <FieldError id={`${uid}-amount-err`} msg={errs.amount} />
      </div>
      <div className="field">
        <label htmlFor={`${uid}-title`}>내역{mode === "이체" && <span className="faint"> (선택)</span>}</label>
        <input
          id={`${uid}-title`}
          className="input"
          value={title}
          enterKeyHint="next"
          autoComplete="off"
          aria-invalid={!!errs.title || undefined}
          aria-describedby={`${uid}-title-err`}
          onChange={(e) => { setTitle(e.target.value); clearErr("title"); }}
          placeholder={mode === "이체" ? "계좌이체" : "예: (점심) 김치찌개"}
        />
        <FieldError id={`${uid}-title-err`} msg={errs.title} />
      </div>
      <div className="row">
        <div className="field">
          <label htmlFor={`${uid}-date`}>날짜</label>
          <input id={`${uid}-date`} className="input" type="date" value={date} onChange={(e) => changeDate(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor={`${uid}-account`}>{mode === "이체" ? "보내는 계좌" : "거래계좌"}</label>
          <select id={`${uid}-account`} className={`input ${account ? "" : "placeholder"}`} value={account} onChange={(e) => { setAccount(e.target.value); clearErr("account"); }} aria-invalid={!!errs.account || undefined} aria-describedby={`${uid}-account-err`}>
            <option value="" disabled>계좌 선택</option>
            {meta.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
          <FieldError id={`${uid}-account-err`} msg={errs.account} />
        </div>
      </div>
      {mode === "이체" && (
        <div className="row">
          <div className="field">
            <label htmlFor={`${uid}-to`}>받는 계좌</label>
            <select id={`${uid}-to`} className={`input ${toAccount ? "" : "placeholder"}`} value={toAccount} onChange={(e) => { setToAccount(e.target.value); clearErr("to"); }} aria-invalid={!!errs.to || undefined} aria-describedby={`${uid}-to-err`}>
              <option value="" disabled>계좌 선택</option>
              {meta.accounts.filter((a) => a.id !== account).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
            <FieldError id={`${uid}-to-err`} msg={errs.to} />
          </div>
          {toIsSavings && meta.savings.length > 0 && (
            <div className="field">
              <label htmlFor={`${uid}-sav`}>예적금 상품</label>
              <select id={`${uid}-sav`} className="input" value={savings} onChange={(e) => setSavings(e.target.value)}>
                <option value="">선택 안 함</option>
                {meta.savings.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
          )}
        </div>
      )}
      <div className="field">
        <span className="field-label" id={`${uid}-cat-l`}>카테고리</span>
        <Chips options={catOptions} value={cats} onChange={setCats} labelledBy={`${uid}-cat-l`} />
      </div>
      {mode !== "이체" && meta.methods.length > 0 && (
        <div className="field">
          <span className="field-label" id={`${uid}-m-l`}>거래방법 <span className="faint">(선택 · 다시 누르면 해제)</span></span>
          <Chips options={meta.methods.map((m) => ({ id: m, name: m }))} value={method ? [method] : []} onChange={(v) => setMethod(v[0] || null)} labelledBy={`${uid}-m-l`} />
        </div>
      )}
      <div className="field">
        <label htmlFor={`${uid}-memo`}>메모 <span className="faint">(선택)</span></label>
        <input id={`${uid}-memo`} className="input" value={memo} onChange={(e) => setMemo(e.target.value)} />
      </div>
      <PhotoPicker photos={photos} onChange={setPhotos} />
      {mode === "이체" && photos.length > 0 && <p className="faint" style={{ marginTop: -8 }}>이체는 출금 기록 페이지에 사진이 붙어요.</p>}
      <div className="form-actions">
        <button id={`${uid}-submit`} className="btn primary block lg" disabled={busy} onClick={submit}>
          {busy ? <><span className="spinner-sm" />{progress || "기록 중…"}</> : photos.length ? `노션에 기록 · 사진 ${photos.length}장` : "노션에 기록"}
        </button>
      </div>
      {picking && <FixedPicker actions={fixedActions} groups={settings.groups} date={date} onPick={applyFixed} onClose={() => setPicking(false)} />}
    </Sheet>
  );
}

// 고정지출 = 퀵버튼 중 '고정지출'로 기록되는 한 줄짜리 지출·수입 (자주 쓰는 지출·이체·적금은 제외)
export function fixedActionsOf(actions: QuickAction[]) {
  return actions.filter((a) => a.entries.length === 1 && a.entries[0].fixed && a.entries[0].types.some((t) => t === "지출" || t === "수입"));
}

function FixedPicker({ actions, groups, date, onPick, onClose }: { actions: QuickAction[]; groups: string[]; date: string; onPick: (a: QuickAction, recorded: string | null) => void; onClose: () => void }) {
  const [monthTx, setMonthTx] = useState<Tx[] | null>(null);
  const [onlyTodo, setOnlyTodo] = useState(false);
  const [y, m] = date.split("-").map(Number);

  useEffect(() => {
    const { from, to } = monthRange(y, m - 1);
    api<Tx[]>(`/api/transactions?from=${from}&to=${to}`).then(setMonthTx).catch(() => setMonthTx([]));
  }, [y, m]);

  // 이번 달에 같은 내역으로 이미 기록했는지 (날짜)
  const recordedOn = (a: QuickAction): string | null => {
    if (!monthTx) return null;
    const t = fillTemplate(a.entries[0].title, date).trim();
    const hit = monthTx.filter((x) => x.title.trim() === t).sort((p, q) => q.date.localeCompare(p.date))[0];
    return hit ? hit.date : null;
  };
  const rows = actions.map((a) => ({ a, rec: recordedOn(a) }));
  const done = rows.filter((r) => r.rec).length;
  const order = [...groups, ...actions.map((a) => a.group).filter((g) => !groups.includes(g))];
  const byGroup = [...new Set(order)]
    .map((g) => ({ g, list: rows.filter((r) => r.a.group === g && (!onlyTodo || !r.rec)) }))
    .filter((x) => x.list.length);

  return (
    <Sheet title="고정지출 불러오기" onClose={onClose} className="fx-sheet">
      <p className="faint" style={{ margin: "-4px 0 12px" }}>고르면 입력 칸이 채워져요. 금액과 날짜를 확인하고 기록하세요.</p>
      <div className="seg sm" role="group" aria-label="보기">
        <button aria-pressed={!onlyTodo} onClick={() => setOnlyTodo(false)}>전체 {actions.length}</button>
        <button aria-pressed={onlyTodo} onClick={() => setOnlyTodo(true)} disabled={!monthTx}>
          {m}월에 아직 {monthTx ? actions.length - done : "…"}
        </button>
      </div>
      {byGroup.map(({ g, list }) => (
        <section key={g} className="fx-group" aria-label={g}>
          <h4>{g}</h4>
          <ul>
            {list.map(({ a, rec }) => {
              const e = a.entries[0];
              const amt = e.amount ?? a.amount;
              const label = fillTemplate(a.label, date);
              return (
                <li key={a.id}>
                  <button
                    className={`fx-row ${rec ? "done" : ""}`}
                    onClick={() => onPick(a, rec)}
                    aria-label={`${label}, ${amt ? `${num(amt)}원` : "금액 입력"}, ${rec ? `${m}월 기록함` : `${m}월 아직`}`}
                  >
                    <span className="fx-main">
                      <span className="fx-label">{label}</span>
                      <span className="faint">{e.account}{e.method ? ` · ${e.method}` : ""}</span>
                    </span>
                    <span className="fx-side">
                      <span className="fx-amt">{amt ? `${num(amt)}원` : "금액 입력"}</span>
                      {monthTx === null ? (
                        <span className="faint">확인 중…</span>
                      ) : rec ? (
                        <span className="status ok"><Icon name="check" size={13} />{rec.slice(5).replace("-", "/")} 기록</span>
                      ) : (
                        <span className="status idle">{m}월 아직</span>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      {onlyTodo && byGroup.length === 0 && <div className="empty">{m}월 고정지출을 모두 기록했어요</div>}
    </Sheet>
  );
}

// ───────────────────────── 기존 거래 수정 ─────────────────────────
export function EditTxSheet({ tx, onClose }: { tx: Tx; onClose: () => void }) {
  const { meta, toast, bump } = useApp();
  const uid = useId();
  const [f, setF] = useState({ ...tx });
  const [busy, setBusy] = useState<"" | "save" | "delete">("");
  const [progress, setProgress] = useState("");
  const [err, setErr] = useState("");
  const [saved, setSaved] = useState<Photo[] | null>(null);
  const [photos, setPhotos] = useState<LocalPhoto[]>([]);
  const set = <K extends keyof Tx>(k: K, v: Tx[K]) => setF((p) => ({ ...p, [k]: v }));
  const fieldsDirty = JSON.stringify(f) !== JSON.stringify(tx);
  const dirty = fieldsDirty || photos.length > 0;

  useEffect(() => {
    api<Photo[]>(`/api/transactions/${tx.id}/photos`).then(setSaved).catch(() => setSaved([]));
  }, [tx.id]);

  async function removeSaved(p: Photo, n: number) {
    if (!confirm(`사진 ${n}을(를) 노션 페이지에서 지울까요?`)) return;
    try {
      await api(`/api/transactions/${tx.id}/photos?block=${p.id}`, { method: "DELETE" });
      setSaved((list) => (list || []).filter((x) => x.id !== p.id));
      toast("사진을 지웠어요");
    } catch (e: any) {
      toast(e.message, true);
    }
  }

  async function save() {
    if (!f.title.trim()) return setErr("내역을 입력하세요");
    setBusy("save");
    try {
      const body: Partial<TxInput> = {
        title: f.title.trim(), date: f.date, amount: f.amount, typeIds: f.typeIds, categoryIds: f.categoryIds,
        accountIds: f.accountIds, method: f.method, fixed: f.fixed, excluded: f.excluded, memo: f.memo,
        ...(meta.savings.length ? { savingsIds: f.savingsIds } : {}),
      };
      if (fieldsDirty) await api(`/api/transactions/${tx.id}`, { method: "PATCH", body: JSON.stringify(body) });
      const base = saved?.length || 0;
      for (let i = 0; i < photos.length; i++) {
        setProgress(`사진 올리는 중 ${i + 1}/${photos.length}`);
        await uploadPhoto(tx.id, photos[i].blob, photoName(f.title.trim(), f.date, base + i + 1));
      }
      toast(photos.length ? `저장했어요 · 사진 ${photos.length}장 추가` : "수정했어요");
      bump();
      onClose();
    } catch (e: any) {
      toast(e.message, true);
    } finally {
      setBusy("");
      setProgress("");
    }
  }
  async function remove() {
    if (!confirm(`'${tx.title}' 거래를 삭제할까요?\n노션 휴지통으로 이동하며, 노션에서 복원할 수 있어요.`)) return;
    setBusy("delete");
    try {
      await api(`/api/transactions/${tx.id}`, { method: "DELETE" });
      toast("삭제했어요");
      bump();
      onClose();
    } catch (e: any) {
      toast(e.message, true);
    } finally {
      setBusy("");
    }
  }

  return (
    <Sheet title="거래 수정" onClose={onClose}>
      <div className="field">
        <label htmlFor={`${uid}-amt`}>금액</label>
        <AmountInput id={`${uid}-amt`} value={f.amount} onChange={(v) => set("amount", v)} />
      </div>
      <div className="field">
        <label htmlFor={`${uid}-title`}>내역</label>
        <input id={`${uid}-title`} className="input" value={f.title} aria-invalid={!!err || undefined} aria-describedby={`${uid}-title-err`} onChange={(e) => { set("title", e.target.value); setErr(""); }} />
        <FieldError id={`${uid}-title-err`} msg={err} />
      </div>
      <div className="row">
        <div className="field">
          <label htmlFor={`${uid}-date`}>날짜</label>
          <input id={`${uid}-date`} className="input" type="date" value={f.date} onChange={(e) => set("date", e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor={`${uid}-acc`}>거래계좌</label>
          <select id={`${uid}-acc`} className="input" value={f.accountIds[0] || ""} onChange={(e) => set("accountIds", e.target.value ? [e.target.value] : [])}>
            <option value="">없음</option>
            {meta.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </div>
      </div>
      <div className="field">
        <span className="field-label" id={`${uid}-type-l`}>구분</span>
        <Chips options={meta.types} value={f.typeIds} onChange={(v) => set("typeIds", v)} multi labelledBy={`${uid}-type-l`} />
      </div>
      <div className="field">
        <span className="field-label" id={`${uid}-cat-l`}>카테고리</span>
        <Chips options={meta.categories} value={f.categoryIds} onChange={(v) => set("categoryIds", v)} multi labelledBy={`${uid}-cat-l`} />
      </div>
      {meta.methods.length > 0 && (
        <div className="field">
          <span className="field-label" id={`${uid}-m-l`}>거래방법 <span className="faint">(선택 · 다시 누르면 해제)</span></span>
          <Chips options={meta.methods.map((m) => ({ id: m, name: m }))} value={f.method ? [f.method] : []} onChange={(v) => set("method", v[0] || null)} labelledBy={`${uid}-m-l`} />
        </div>
      )}
      {meta.savings.length > 0 && (
        <div className="field">
          <span className="field-label" id={`${uid}-s-l`}>예적금관리</span>
          <Chips options={meta.savings} value={f.savingsIds} onChange={(v) => set("savingsIds", v)} labelledBy={`${uid}-s-l`} />
        </div>
      )}
      <div className="field">
        <label htmlFor={`${uid}-memo`}>메모</label>
        <input id={`${uid}-memo`} className="input" value={f.memo} onChange={(e) => set("memo", e.target.value)} />
      </div>
      <div className="row" style={{ flexWrap: "wrap", gap: 16 }}>
        <label className="check"><input type="checkbox" checked={f.fixed} onChange={(e) => set("fixed", e.target.checked)} />고정지출</label>
        <label className="check"><input type="checkbox" checked={f.excluded} onChange={(e) => set("excluded", e.target.checked)} />통계 제외</label>
      </div>
      {saved === null ? (
        <div className="faint" style={{ display: "flex", alignItems: "center", gap: 8 }}><span className="spinner-sm" />사진 확인 중…</div>
      ) : saved.length > 0 && (
        <div className="field">
          <span className="field-label">노션에 붙은 사진 {saved.length}장</span>
          <ul className="thumbs">
            {saved.map((p, i) => (
              <li key={p.id} className="thumb">
                <a className="thumb-img" href={p.url} target="_blank" rel="noreferrer" aria-label={`사진 ${i + 1} 크게 보기`}>
                  <img src={p.url} alt="" loading="lazy" />
                </a>
                <button type="button" className="thumb-x" onClick={() => removeSaved(p, i + 1)} aria-label={`사진 ${i + 1} 노션에서 지우기`}>
                  <Icon name="trash" size={14} stroke={2.5} />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <PhotoPicker photos={photos} onChange={setPhotos} existing={saved?.length || 0} />
      {tx.url && (
        <a href={tx.url} target="_blank" rel="noreferrer" className="btn small" style={{ textDecoration: "none", color: "var(--text-2)", marginTop: 4 }}>
          <Icon name="external" size={16} />노션에서 열기
        </a>
      )}
      <div className="form-actions">
        <button className="btn danger icon" disabled={!!busy} onClick={remove} aria-label="이 거래 삭제">
          {busy === "delete" ? <span className="spinner-sm" /> : <Icon name="trash" size={20} />}
        </button>
        <button className="btn primary lg" style={{ flex: 1 }} disabled={!!busy || !dirty} onClick={save}>
          {busy === "save" ? <><span className="spinner-sm" />{progress || "저장 중…"}</> : dirty ? (photos.length ? `저장 · 사진 ${photos.length}장` : "저장") : "변경 없음"}
        </button>
      </div>
    </Sheet>
  );
}
