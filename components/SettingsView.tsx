"use client";
import { useEffect, useId, useState } from "react";
import { num } from "@/lib/client";
import { DEFAULT_SETTINGS } from "@/lib/defaults";
import type { ActionEntry, QuickAction, Settings } from "@/lib/types";
import { useApp } from "./AppContext";
import Icon from "./Icon";
import Sheet, { FieldError } from "./Sheet";

const uid = () => Math.random().toString(36).slice(2, 9);

export default function SettingsView({ onDirty }: { onDirty: (dirty: boolean) => void }) {
  const { meta, settings, saveSettings, toast } = useApp();
  const [s, setS] = useState<Settings>(settings);
  const [editing, setEditing] = useState<QuickAction | null>(null);
  const [busy, setBusy] = useState(false);
  const dirty = JSON.stringify(s) !== JSON.stringify(settings);
  const fid = useId();
  useEffect(() => {
    onDirty(dirty);
    return () => onDirty(false);
  }, [dirty, onDirty]);

  const groups = (() => {
    const order = [...s.groups];
    for (const a of s.actions) if (!order.includes(a.group)) order.push(a.group);
    return order;
  })();

  const moveAction = (id: string, d: number) => {
    const list = [...s.actions];
    const i = list.findIndex((a) => a.id === id);
    const g = list[i].group;
    let j = i + d;
    while (j >= 0 && j < list.length && list[j].group !== g) j += d;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    setS({ ...s, actions: list });
  };
  const moveGroup = (g: string, d: number) => {
    const list = [...groups];
    const i = list.indexOf(g);
    const j = i + d;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    setS({ ...s, groups: list });
  };
  const upsert = (a: QuickAction) => {
    const exists = s.actions.some((x) => x.id === a.id);
    setS({
      ...s,
      groups: s.groups.includes(a.group) ? s.groups : [...s.groups, a.group],
      actions: exists ? s.actions.map((x) => (x.id === a.id ? a : x)) : [...s.actions, a],
    });
    setEditing(null);
  };
  const remove = (id: string) => {
    if (!confirm("이 퀵버튼을 삭제할까요?")) return;
    setS({ ...s, actions: s.actions.filter((a) => a.id !== id) });
    setEditing(null);
  };

  async function save() {
    setBusy(true);
    try {
      const used = new Set(s.actions.map((a) => a.group));
      await saveSettings({ ...s, groups: groups.filter((g) => used.has(g)) });
      toast(meta.settingsInNotion ? "설정을 노션에 저장했어요" : "설정을 이 기기에 저장했어요");
    } catch (e: any) {
      toast(e.message, true);
    } finally {
      setBusy(false);
    }
  }

  function exportJson() {
    const blob = new Blob([JSON.stringify(s, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "budget-book-settings.json";
    a.click();
  }
  function importJson(file: File) {
    file.text().then((txt) => {
      try {
        const parsed = JSON.parse(txt) as Settings;
        if (!Array.isArray(parsed.actions)) throw new Error();
        setS({ ...parsed, version: 1, groups: parsed.groups || [], accountOrder: parsed.accountOrder ?? s.accountOrder });
        toast("불러왔어요. 저장을 눌러 적용하세요.");
      } catch {
        toast("올바른 설정 파일이 아닙니다", true);
      }
    });
  }

  const newAction = (transfer: boolean): QuickAction => ({
    id: uid(),
    group: groups[0] || "자주 쓰는 지출",
    label: "",
    amount: null,
    entries: transfer
      ? [
          { title: "", types: ["이체(출금)"], categories: [], account: meta.accounts[0]?.name || "" },
          { title: "", types: ["이체(입금)"], categories: [], account: meta.accounts[1]?.name || "" },
        ]
      : [{ title: "", types: ["지출"], categories: [], account: meta.accounts[0]?.name || "" }],
  });

  return (
    <div className="page">
      <button className="btn primary block lg" disabled={!dirty || busy} onClick={save}>
        {busy ? <><span className="spinner-sm" />저장 중…</> : dirty ? "변경사항 저장" : <><Icon name="check" size={18} />저장됨</>}
      </button>
      <div className="banner">
        <Icon name="alert" size={18} />
        {meta.settingsInNotion
          ? "퀵버튼 설정은 노션 설정 페이지에 저장되어 모든 기기에서 같이 쓰입니다."
          : "퀵버튼 설정은 이 기기 브라우저에 저장됩니다. 여러 기기에서 쓰려면 NOTION_SETTINGS_PAGE_ID를 설정하거나 JSON 내보내기/가져오기를 쓰세요."}
      </div>

      <div className="card">
        <h2>기본값</h2>
        <div className="row">
          <div className="field">
            <label htmlFor={`${fid}-acc`}>기본 거래계좌</label>
            <select id={`${fid}-acc`} className="input" value={s.defaultAccount || ""} onChange={(e) => setS({ ...s, defaultAccount: e.target.value || undefined })}>
              <option value="">(첫 번째 계좌)</option>
              {meta.accounts.map((a) => <option key={a.id}>{a.name}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor={`${fid}-m`}>기본 거래방법</label>
            <select id={`${fid}-m`} className="input" value={s.defaultMethod || ""} onChange={(e) => setS({ ...s, defaultMethod: e.target.value || undefined })}>
              <option value="">없음</option>
              {meta.methods.map((m) => <option key={m}>{m}</option>)}
            </select>
          </div>
        </div>
      </div>

      <div className="card">
        <h2>퀵버튼 <span className="toolbar">
          <button className="btn small" onClick={() => setEditing(newAction(false))}><Icon name="plus" size={16} />지출/수입</button>
          <button className="btn small" onClick={() => setEditing(newAction(true))}><Icon name="plus" size={16} />이체</button>
        </span></h2>
        {groups.map((g, gi) => {
          const list = s.actions.filter((a) => a.group === g);
          if (!list.length) return null;
          return (
            <div key={g} style={{ marginBottom: 12 }}>
              <h3 className="group-head" style={{ margin: 0 }}>
                <span>{g}<span className="count">{list.length}</span></span>
                <span className="toolbar">
                  <button className="btn small icon" disabled={gi === 0} onClick={() => moveGroup(g, -1)} aria-label={`${g} 그룹 위로`}><Icon name="up" size={18} /></button>
                  <button className="btn small icon" disabled={gi === groups.length - 1} onClick={() => moveGroup(g, 1)} aria-label={`${g} 그룹 아래로`}><Icon name="down" size={18} /></button>
                </span>
              </h3>
              {list.map((a, ai) => {
                const missing = checkMissing(a, meta);
                const name = a.label || "(이름 없음)";
                return (
                  <div className="tx" key={a.id}>
                    <button type="button" className="main act-edit" onClick={() => setEditing(a)} aria-label={`${name} 편집`}>
                      <span className="t">
                        {name}
                        {a.instant && <span className="badge"><Icon name="zap" size={12} />즉시</span>}
                      </span>
                      <span className="s">
                        {a.amount ? `${num(a.amount)}원` : "금액 입력"} · {a.entries.map((e) => e.account).join(" → ")}
                      </span>
                      {missing.length > 0 && (
                        <span className="err-text missing-line"><Icon name="alert" size={14} />노션에 없음: {missing.join(", ")}</span>
                      )}
                    </button>
                    <button className="btn small icon" disabled={ai === 0} onClick={() => moveAction(a.id, -1)} aria-label={`${name} 위로`}><Icon name="up" size={18} /></button>
                    <button className="btn small icon" disabled={ai === list.length - 1} onClick={() => moveAction(a.id, 1)} aria-label={`${name} 아래로`}><Icon name="down" size={18} /></button>
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>

      <div className="card">
        <h2>백업</h2>
        <div className="toolbar">
          <button className="btn small" onClick={exportJson}>JSON 내보내기</button>
          <label className="btn small">
            JSON 가져오기
            <input type="file" accept="application/json" className="sr-only" onChange={(e) => e.target.files?.[0] && importJson(e.target.files[0])} />
          </label>
          <button className="btn small danger" onClick={() => confirm("퀵버튼을 예시 기본값으로 되돌릴까요?\n(저장을 누르기 전까지는 반영되지 않아요)") && setS(DEFAULT_SETTINGS)}>기본값으로</button>
        </div>
        <p className="faint">내역에 <b>{"{M}"}</b>을 넣으면 기록하는 날짜의 월(예: 12)로 바뀝니다. 예) {"{M}"}월 관리비</p>
      </div>

      {editing && <ActionEditor action={editing} groups={groups} onSave={upsert} onDelete={() => remove(editing.id)} onClose={() => setEditing(null)} />}
    </div>
  );
}

function checkMissing(a: QuickAction, meta: ReturnType<typeof useApp>["meta"]) {
  const out: string[] = [];
  const has = (list: { name: string }[], n: string) => list.some((x) => x.name === n);
  for (const e of a.entries) {
    if (!has(meta.accounts, e.account)) out.push(`계좌 ${e.account || "(없음)"}`);
    for (const t of e.types) if (!has(meta.types, t)) out.push(`구분 ${t}`);
    for (const c of e.categories) if (!has(meta.categories, c)) out.push(`카테고리 ${c}`);
    if (e.savings && !has(meta.savings, e.savings)) out.push(`예적금 ${e.savings}`);
  }
  return out;
}

function NameChips({ options, value, onChange, multi, labelledBy }: { options: string[]; value: string[]; onChange: (v: string[]) => void; multi?: boolean; labelledBy?: string }) {
  const extra = value.filter((v) => !options.includes(v));
  return (
    <div className="chips" role="group" aria-labelledby={labelledBy}>
      {[...options, ...extra].map((o) => {
        const on = value.includes(o);
        return (
          <button
            type="button"
            key={o}
            className={`chip ${extra.includes(o) ? "missing" : ""}`}
            aria-pressed={on}
            title={extra.includes(o) ? "노션에 없는 이름이에요" : undefined}
            onClick={() => onChange(multi ? (on ? value.filter((x) => x !== o) : [...value, o]) : on ? [] : [o])}
          >
            {o}
          </button>
        );
      })}
    </div>
  );
}

function ActionEditor({ action, groups, onSave, onDelete, onClose }: { action: QuickAction; groups: string[]; onSave: (a: QuickAction) => void; onDelete: () => void; onClose: () => void }) {
  const { meta } = useApp();
  const id = useId();
  const [a, setA] = useState<QuickAction>(JSON.parse(JSON.stringify(action)));
  const [errs, setErrs] = useState<Record<string, string>>({});
  const setEntry = (i: number, patch: Partial<ActionEntry>) => {
    setA({ ...a, entries: a.entries.map((e, j) => (j === i ? { ...e, ...patch } : e)) });
    if ("title" in patch && errs[`t${i}`]) setErrs({ ...errs, [`t${i}`]: "" });
  };
  const edit = (patch: Partial<QuickAction>, key: string) => {
    setA({ ...a, ...patch });
    if (errs[key]) setErrs({ ...errs, [key]: "" });
  };

  function done() {
    const e: Record<string, string> = {};
    if (!a.label.trim()) e.label = "버튼 이름을 입력하세요";
    if (!a.group.trim()) e.group = "그룹을 입력하세요";
    if (a.instant && !a.amount) e.amount = "즉시 기록은 금액을 정해둔 버튼만 쓸 수 있어요";
    a.entries.forEach((x, i) => { if (!x.title.trim()) e[`t${i}`] = "내역을 입력하세요"; });
    setErrs(e);
    const first = Object.keys(e)[0];
    if (first) return document.getElementById(`${id}-${first}`)?.focus();
    onSave({ ...a, label: a.label.trim(), group: a.group.trim() });
  }
  const err = (k: string) => ({ "aria-invalid": !!errs[k] || undefined, "aria-describedby": `${id}-${k}-err` });

  return (
    <Sheet title={action.label ? "퀵버튼 수정" : "퀵버튼 추가"} onClose={onClose}>
      <div className="row">
        <div className="field">
          <label htmlFor={`${id}-label`}>버튼 이름</label>
          <input id={`${id}-label`} className="input" value={a.label} onChange={(e) => edit({ label: e.target.value }, "label")} placeholder="예: 커피" {...err("label")} />
          <FieldError id={`${id}-label-err`} msg={errs.label} />
        </div>
        <div className="field">
          <label htmlFor={`${id}-group`}>그룹</label>
          <input id={`${id}-group`} className="input" list={`${id}-groups`} value={a.group} onChange={(e) => edit({ group: e.target.value }, "group")} {...err("group")} />
          <FieldError id={`${id}-group-err`} msg={errs.group} />
          <datalist id={`${id}-groups`}>{groups.map((g) => <option key={g} value={g} />)}</datalist>
        </div>
      </div>
      <div className="row">
        <div className="field">
          <label htmlFor={`${id}-amount`}>금액 <span className="faint">(비우면 누를 때 입력)</span></label>
          <div className="input-wrap">
            <input
              id={`${id}-amount`}
              className="input"
              inputMode="numeric"
              value={a.amount ? a.amount.toLocaleString("ko-KR") : ""}
              onChange={(e) => edit({ amount: Number(e.target.value.replace(/[^\d]/g, "")) || null }, "amount")}
              {...err("amount")}
            />
            <span className="suffix">원</span>
          </div>
          <FieldError id={`${id}-amount-err`} msg={errs.amount} />
        </div>
        <div className="field" style={{ justifyContent: "flex-end" }}>
          <label className="check" style={{ paddingBottom: 10 }}>
            <input type="checkbox" checked={!!a.instant} onChange={(e) => edit({ instant: e.target.checked }, "amount")} />
            확인 없이 즉시 기록
          </label>
        </div>
      </div>

      {a.entries.map((e, i) => (
        <div className="entry-box" key={i}>
          <div className="row" style={{ alignItems: "center", marginBottom: 8 }}>
            <b>항목 {i + 1}{a.entries.length > 1 ? (e.types.some((t) => t.includes("출금")) ? " (출금)" : e.types.some((t) => t.includes("입금")) ? " (입금)" : "") : ""}</b>
            {a.entries.length > 1 && (
              <button className="btn small danger" style={{ flex: "0 0 auto", marginLeft: "auto" }} onClick={() => setA({ ...a, entries: a.entries.filter((_, j) => j !== i) })}><Icon name="trash" size={16} />항목 삭제</button>
            )}
          </div>
          <div className="field">
            <label htmlFor={`${id}-t${i}`}>내역</label>
            <input id={`${id}-t${i}`} {...err(`t${i}`)} className="input" value={e.title} onChange={(ev) => setEntry(i, { title: ev.target.value })} placeholder="예: {M}월 관리비" />
            <FieldError id={`${id}-t${i}-err`} msg={errs[`t${i}`]} />
          </div>
          <div className="row">
            <div className="field">
              <label htmlFor={`${id}-acc${i}`}>거래계좌</label>
              <select id={`${id}-acc${i}`} className="input" value={e.account} onChange={(ev) => setEntry(i, { account: ev.target.value })}>
                {!meta.accounts.some((x) => x.name === e.account) && <option value={e.account}>{e.account ? `${e.account} (노션에 없음)` : "선택"}</option>}
                {meta.accounts.map((x) => <option key={x.id}>{x.name}</option>)}
              </select>
            </div>
            <div className="field">
              <label htmlFor={`${id}-m${i}`}>거래방법</label>
              <select id={`${id}-m${i}`} className="input" value={e.method || ""} onChange={(ev) => setEntry(i, { method: ev.target.value || null })}>
                <option value="">없음</option>
                {meta.methods.map((m) => <option key={m}>{m}</option>)}
              </select>
            </div>
          </div>
          <div className="field">
            <span className="field-label" id={`${id}-ty${i}`}>구분</span>
            <NameChips labelledBy={`${id}-ty${i}`} options={meta.types.map((t) => t.name)} value={e.types} onChange={(v) => setEntry(i, { types: v })} multi />
          </div>
          <div className="field">
            <span className="field-label" id={`${id}-ca${i}`}>카테고리</span>
            <NameChips labelledBy={`${id}-ca${i}`} options={meta.categories.map((c) => c.name)} value={e.categories} onChange={(v) => setEntry(i, { categories: v })} multi />
          </div>
          {meta.savings.length > 0 && (
            <div className="field">
              <label htmlFor={`${id}-sav${i}`}>예적금 상품</label>
              <select id={`${id}-sav${i}`} className="input" value={e.savings || ""} onChange={(ev) => setEntry(i, { savings: ev.target.value || null })}>
                <option value="">없음</option>
                {meta.savings.map((x) => <option key={x.id}>{x.name}</option>)}
              </select>
            </div>
          )}
          <div className="row">
            <div className="field">
              <label htmlFor={`${id}-memo${i}`}>메모</label>
              <input id={`${id}-memo${i}`} className="input" value={e.memo || ""} onChange={(ev) => setEntry(i, { memo: ev.target.value })} />
            </div>
            <div className="field">
              <label htmlFor={`${id}-amt${i}`}>이 항목만 고정 금액</label>
              <input
                id={`${id}-amt${i}`} className="input"
                inputMode="numeric"
                placeholder="버튼 금액 사용"
                value={e.amount ? e.amount.toLocaleString("ko-KR") : ""}
                onChange={(ev) => setEntry(i, { amount: Number(ev.target.value.replace(/[^\d]/g, "")) || null })}
              />
            </div>
          </div>
          <div className="row">
            <label className="check"><input type="checkbox" checked={!!e.fixed} onChange={(ev) => setEntry(i, { fixed: ev.target.checked })} />고정지출</label>
            <label className="check"><input type="checkbox" checked={!!e.excluded} onChange={(ev) => setEntry(i, { excluded: ev.target.checked })} />통계 제외</label>
          </div>
        </div>
      ))}
      <button
        className="btn small"
        style={{ marginBottom: 14 }}
        onClick={() => setA({ ...a, entries: [...a.entries, { title: "", types: ["이체(입금)"], categories: [], account: meta.accounts[0]?.name || "" }] })}
      >
        <Icon name="plus" size={16} />항목 추가 (한 번에 여러 건 기록)
      </button>
      <p className="faint" style={{ textAlign: "center" }}>확인 후 설정 화면의 ‘변경사항 저장’을 눌러야 반영됩니다.</p>
      <div className="form-actions">
        {action.label && <button className="btn danger icon" onClick={onDelete} aria-label="이 퀵버튼 삭제"><Icon name="trash" size={20} /></button>}
        <button className="btn primary lg" style={{ flex: 1 }} onClick={done}>확인</button>
      </div>
    </Sheet>
  );
}
