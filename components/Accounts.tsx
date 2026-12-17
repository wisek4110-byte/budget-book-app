"use client";
import { useEffect, useId, useRef, useState } from "react";
import { api, num, today, won } from "@/lib/client";
import type { Account, AccountInput, Balance, BalancesResponse, SavingsSummary } from "@/lib/types";
import { useApp } from "./AppContext";
import Icon from "./Icon";
import Sheet, { FieldError, Skeleton } from "./Sheet";

function daysBetween(a: string, b: string) {
  return Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
}
const dot = (d: string) => d.replace(/-/g, ".");
const pct = (r: number) => `${Math.round(r * 1000) / 10}%`;
const WITH_SAVINGS = "bb-acc-with-savings";

export default function Accounts() {
  const { meta, version, toast } = useApp();
  const [data, setData] = useState<BalancesResponse | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [withSavings, setWithSavings] = useState(true);
  const t = today();

  useEffect(() => {
    setWithSavings(localStorage.getItem(WITH_SAVINGS) !== "0");
  }, []);
  const pickSavings = (v: boolean) => {
    setWithSavings(v);
    localStorage.setItem(WITH_SAVINGS, v ? "1" : "0");
  };

  useEffect(() => {
    api<BalancesResponse>(`/api/balances?today=${t}`)
      .then(setData)
      .catch((e) => toast(e.message, true));
  }, [version, t, toast]);

  if (!data) return <div className="page"><div className="card"><Skeleton rows={2} /></div><div className="card"><Skeleton rows={4} /></div></div>;

  // 앱에서 정한 계좌 순서 (meta.accounts가 이미 그 순서)
  const rank = new Map(meta.accounts.map((a, i) => [a.id, i]));
  const list = [...data.accounts].sort((a, b) => (rank.get(a.id) ?? 999) - (rank.get(b.id) ?? 999));

  const savingsBal = list.filter((a) => a.savings).reduce((s, a) => s + a.balance, 0);
  const hasSavingsAcc = list.some((a) => a.savings);
  const total = list.reduce((s, a) => s + (withSavings || !a.savings ? a.balance : 0), 0);
  const budgeted = list.filter((a) => a.budget && a.baseDay);
  const totalBudget = budgeted.reduce((s, a) => s + (a.budget || 0), 0);
  const totalSpent = budgeted.reduce((s, a) => s + a.periodSpent, 0);

  return (
    <div className="page">
      <div className="card">
        {hasSavingsAcc && (
          <div className="seg sm" role="group" aria-label="전체 잔액에 적금 계좌 포함">
            <button aria-pressed={withSavings} onClick={() => pickSavings(true)}>적금 포함</button>
            <button aria-pressed={!withSavings} onClick={() => pickSavings(false)}>적금 제외</button>
          </div>
        )}
        <div className="hero-label">{withSavings ? "전체 계좌 잔액" : "적금 뺀 계좌 잔액"}</div>
        <div className="hero-num">{won(total)}</div>
        {hasSavingsAcc && <div className="faint">적금 계좌 {won(savingsBal)} {withSavings ? "포함" : "제외"}</div>}
        {totalBudget > 0 && (
          <div className="stat-row">
            <div className="stat"><div className="faint">이번 기간 예산</div><div className="v">{won(totalBudget)}</div></div>
            <div className="stat"><div className="faint">남은 예산</div><div className={`v ${totalBudget - totalSpent < 0 ? "amt expense" : ""}`}>{won(totalBudget - totalSpent)}</div></div>
          </div>
        )}
      </div>

      {editing ? (
        <AccountEditor onDone={() => setEditing(false)} />
      ) : (
        <>
          <div className="list-head">
            <h2>계좌 {list.length}개</h2>
            <button className="btn small" onClick={() => setEditing(true)}>
              <Icon name="list" size={16} />편집
            </button>
          </div>
          {list.map((a) => (
            <AccountCard key={a.id} a={a} t={t} open={open === a.id} onToggle={() => setOpen(open === a.id ? null : a.id)} excluded={a.savings && !withSavings} />
          ))}
        </>
      )}

      {data.savings.length > 0 && <SavingsSection items={data.savings} t={t} />}

      <p className="faint" style={{ textAlign: "center" }}>
        잔액 = 노션 &apos;계산용 금액&apos; 합계 · 예산 사용 = 기준일부터의 지출 합계 · 모은 돈 = 상품에 연결된 거래 합계 · 카드를 누르면 설명 보기
      </p>
    </div>
  );
}

function AccountCard({ a, t, open, onToggle, excluded }: { a: Balance; t: string; open: boolean; onToggle: () => void; excluded: boolean }) {
  const hasBudget = !!(a.budget && a.baseDay && a.periodStart && a.periodEnd);
  const ratio = hasBudget ? a.periodSpent / (a.budget as number) : 0;
  const left = hasBudget ? (a.budget as number) - a.periodSpent : 0;
  const daysLeft = hasBudget ? daysBetween(t, a.periodEnd!) + 1 : 0;
  const status = ratio > 1 ? "over" : ratio > 0.85 ? "warn" : "ok";
  const hasDetail = !!(a.briefing || a.description);
  const Tag = hasDetail ? "button" : "div";
  return (
    <Tag
      className={`card acc ${excluded ? "muted" : ""}`}
      {...(hasDetail ? { type: "button" as const, "aria-expanded": open, onClick: onToggle } : {})}
    >
      <span className="acc-head">
        <span className="acc-title">
          <span className="acc-name">
            {a.name}
            {hasBudget && <span className={`status ${status}`}>{status === "over" ? "초과" : status === "warn" ? "주의" : "여유"}</span>}
            {excluded && <span className="tag">합계 제외</span>}
          </span>
          <span className="faint">{a.kinds.join(" ")}</span>
        </span>
        <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
          <span className={`acc-bal ${a.balance < 0 ? "amt expense" : ""}`}>{won(a.balance)}</span>
          {hasDetail && <Icon name="down" size={18} className="chev" />}
        </span>
      </span>
      {hasBudget && (
        <>
          <span className="bar" role="progressbar" aria-label={`${a.name} 예산 사용률`} aria-valuenow={Math.round(ratio * 100)} aria-valuemin={0} aria-valuemax={100}>
            <span className={status === "ok" ? "" : status} style={{ width: `${Math.min(ratio, 1) * 100}%` }} />
          </span>
          <span className="acc-meta">
            <span>사용 {num(a.periodSpent)} / {num(a.budget!)}원 ({Math.round(ratio * 100)}%)</span>
            <span className={left < 0 ? "amt expense" : ""}>{left >= 0 ? `남음 ${num(left)}원` : `초과 ${num(-left)}원`}</span>
          </span>
          <span className="acc-meta">
            <span>{a.periodStart!.slice(5).replace("-", "/")} ~ {a.periodEnd!.slice(5).replace("-", "/")} · {daysLeft}일 남음</span>
            {left > 0 && daysLeft > 0 && <span>하루 {num(left / daysLeft)}원</span>}
          </span>
        </>
      )}
      {!hasBudget && a.budget ? <span className="faint">월 할당예산 {won(a.budget)} (예산 기준일 미설정)</span> : null}
      {open && (
        <>
          {a.briefing && <span className="briefing">{a.briefing}</span>}
          {a.description && <span className="briefing">{a.description}</span>}
        </>
      )}
    </Tag>
  );
}

// ───────────────────────── 적금별 모은 돈 ─────────────────────────
function SavingsSection({ items, t }: { items: SavingsSummary[]; t: string }) {
  const [showDone, setShowDone] = useState(false);
  const active = items.filter((s) => !s.matured);
  const done = items.filter((s) => s.matured);
  const sum = active.reduce((s, x) => s + x.saved, 0);
  return (
    <>
      <div className="list-head">
        <h2>적금별 모은 돈</h2>
        {active.length > 1 && <span className="faint">합계 <b className="num">{won(sum)}</b></span>}
      </div>
      {active.map((s) => <SavingsCard key={s.id} s={s} t={t} />)}
      {active.length === 0 && <div className="card faint">진행 중인 상품이 없어요.</div>}
      {done.length > 0 && (
        <>
          <button className="btn small block" aria-expanded={showDone} onClick={() => setShowDone(!showDone)}>
            만기된 상품 {done.length}개 {showDone ? "접기" : "보기"}
            <Icon name={showDone ? "up" : "down"} size={16} />
          </button>
          {showDone && done.map((s) => <SavingsCard key={s.id} s={s} t={t} />)}
        </>
      )}
    </>
  );
}

function SavingsCard({ s, t }: { s: SavingsSummary; t: string }) {
  const isDeposit = s.kind === "예금";
  const ratio = s.target ? s.saved / s.target : 0;
  const dday = s.end ? daysBetween(t, s.end) : null;
  const rate = s.rate != null ? ` · 연 ${pct(s.rate)}` : "";
  return (
    <div className={`card acc sav ${s.matured ? "muted" : ""}`}>
      <span className="acc-head">
        <span className="acc-title">
          <span className="acc-name">
            {s.name}
            {s.kind && <span className="tag">{s.kind}</span>}
            {s.matured && <span className="tag">만기</span>}
          </span>
          <span className="faint">{s.bank || "은행 미입력"}{rate}</span>
        </span>
        <span className="sav-amt">
          <small>{s.matured ? "모았던 돈" : "모은 돈"}</small>
          <span className="acc-bal">{won(s.saved)}</span>
        </span>
      </span>
      {!s.matured && !isDeposit && s.target ? (
        <>
          <span className="bar" role="progressbar" aria-label={`${s.name} 목표 원금 대비 모은 돈`} aria-valuenow={Math.round(ratio * 100)} aria-valuemin={0} aria-valuemax={100}>
            <span className="good" style={{ width: `${Math.min(ratio, 1) * 100}%` }} />
          </span>
          <span className="acc-meta">
            <span>만기 원금 {num(s.target)}원의 {Math.round(ratio * 100)}%</span>
            <span>{s.target - s.saved > 0 ? `남은 ${num(s.target - s.saved)}원` : "다 모았어요"}</span>
          </span>
        </>
      ) : null}
      <span className="acc-meta">
        <span>
          {s.payment ? (isDeposit ? `원금 ${num(s.payment)}원` : `월 ${num(s.payment)}원`) : "납입액 미입력"}
          {!isDeposit && ` · ${s.count}회 납입`}
          {s.months ? ` / ${s.months}개월` : ""}
        </span>
        {!s.matured && !isDeposit && (
          <span className={`status ${s.paidThisMonth ? "ok" : "idle"}`}>{s.paidThisMonth ? "이번 달 납입" : "이번 달 아직"}</span>
        )}
      </span>
      {(s.end || s.maturityAmount) && (
        <span className="acc-meta">
          <span>
            {s.end ? `만기 ${dot(s.end)}` : ""}
            {!s.matured && dday != null ? (dday >= 0 ? ` · D-${dday}` : " · 만기일 지남") : ""}
          </span>
          {s.maturityAmount ? <span>{s.matured ? "만기 수령" : "예상 수령"} {num(s.maturityAmount)}원</span> : null}
        </span>
      )}
    </div>
  );
}

// ───────────────────────── 편집: 순서 정하기 · 계좌 추가 → 저장 ─────────────────────────
type Draft = { id: string; name: string; kinds: string[]; input?: AccountInput }; // input이 있으면 아직 노션에 없는 새 계좌

function AccountEditor({ onDone }: { onDone: () => void }) {
  const { meta, settings, saveSettings, toast, bump, reloadMeta } = useApp();
  const initial = useRef<Draft[]>(meta.accounts.map((a) => ({ id: a.id, name: a.name, kinds: a.kinds })));
  const [draft, setDraft] = useState<Draft[]>(initial.current);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const rows = useRef(new Map<string, HTMLLIElement>());
  const drag = useRef<{ id: string; startY: number } | null>(null);
  const [dragging, setDragging] = useState<{ id: string; dy: number } | null>(null);
  const dirty = JSON.stringify(draft.map((d) => d.id)) !== JSON.stringify(initial.current.map((d) => d.id));
  const newCount = draft.filter((d) => d.input).length;

  const move = (i: number, d: number, focus = true) => {
    const j = i + d;
    if (j < 0 || j >= draft.length) return;
    const list = [...draft];
    [list[i], list[j]] = [list[j], list[i]];
    setDraft(list);
    if (!focus) return;
    // 옮긴 뒤에도 같은 계좌의 화살표에 초점 유지 (끝에 닿으면 반대쪽 화살표로)
    const id = list[j].id;
    requestAnimationFrame(() => {
      const want = document.getElementById(`ord-${id}-${d < 0 ? "up" : "down"}`) as HTMLButtonElement | null;
      (want && !want.disabled ? want : document.getElementById(`ord-${id}-${d < 0 ? "down" : "up"}`))?.focus();
    });
  };

  // 손잡이를 끌어서 순서 바꾸기: 옆 줄의 절반을 넘으면 자리를 바꿈
  const onGripDown = (e: React.PointerEvent, id: string) => {
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { id, startY: e.clientY };
    setDragging({ id, dy: 0 });
  };
  const onGripMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const list = draftRef.current;
    const i = list.findIndex((x) => x.id === d.id);
    const cur = rows.current.get(d.id);
    let dy = e.clientY - d.startY;
    if (cur) {
      const next = list[i + 1] && rows.current.get(list[i + 1].id);
      const prev = list[i - 1] && rows.current.get(list[i - 1].id);
      if (next && dy > (next.offsetTop - cur.offsetTop) / 2) {
        const h = next.offsetTop - cur.offsetTop;
        d.startY += h;
        dy -= h;
        move(i, 1, false);
      } else if (prev && dy < -(cur.offsetTop - prev.offsetTop) / 2) {
        const h = cur.offsetTop - prev.offsetTop;
        d.startY -= h;
        dy += h;
        move(i, -1, false);
      }
    }
    setDragging({ id: d.id, dy });
  };
  const onGripUp = () => {
    drag.current = null;
    setDragging(null);
  };

  const cancel = () => {
    if ((dirty || newCount) && !confirm("바꾼 순서와 추가한 계좌를 저장하지 않고 나갈까요?")) return;
    onDone();
  };

  async function save() {
    setBusy(true);
    let list = draft;
    let created = 0;
    try {
      for (const d of list.filter((x) => x.input)) {
        const acc = await api<Account>("/api/accounts", { method: "POST", body: JSON.stringify({ account: d.input }) });
        list = list.map((x) => (x.id === d.id ? { id: acc.id, name: acc.name, kinds: acc.kinds } : x));
        setDraft(list); // 중간에 실패해도 이미 만든 계좌는 다시 만들지 않음
        created++;
      }
      await saveSettings({ ...settings, accountOrder: list.map((x) => x.id) });
      if (created) await reloadMeta();
      bump();
      toast(created ? `계좌 ${created}개를 노션에 추가하고 순서를 저장했어요` : "계좌 순서를 저장했어요");
      onDone();
    } catch (e: any) {
      toast(created ? `계좌 ${created}개는 추가했지만 저장을 마치지 못했어요: ${e.message}` : e.message, true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card editor" data-noswipe>
      <h2>
        계좌 순서 · 추가
        <small>손잡이를 끌거나 화살표로 옮기세요</small>
      </h2>
      <ol className="ord-list">
        {draft.map((d, i) => (
          <li
            key={d.id}
            ref={(el) => {
              if (el) rows.current.set(d.id, el);
              else rows.current.delete(d.id);
            }}
            className={`ord-row ${dragging?.id === d.id ? "dragging" : ""}`}
            style={dragging?.id === d.id ? { transform: `translateY(${dragging.dy}px)` } : undefined}
          >
            <span className="ord-grip" aria-hidden onPointerDown={(e) => onGripDown(e, d.id)} onPointerMove={onGripMove} onPointerUp={onGripUp} onPointerCancel={onGripUp}>
              <Icon name="grip" size={20} />
            </span>
            <span className="ord-n" aria-hidden>{i + 1}</span>
            <span className="ord-name">
              <span className="t">{d.name}{d.input && <span className="tag new">새 계좌</span>}</span>
              {d.kinds.length > 0 && <span className="faint">{d.kinds.join(" ")}</span>}
            </span>
            <span className="ord-btns">
              <button id={`ord-${d.id}-up`} className="icon-btn" aria-label={`${d.name} 위로`} disabled={i === 0 || busy} onClick={() => move(i, -1)}><Icon name="up" size={20} /></button>
              <button id={`ord-${d.id}-down`} className="icon-btn" aria-label={`${d.name} 아래로`} disabled={i === draft.length - 1 || busy} onClick={() => move(i, 1)}><Icon name="down" size={20} /></button>
              {d.input && (
                <button className="icon-btn" aria-label={`${d.name} 추가 취소`} disabled={busy} onClick={() => setDraft(draft.filter((x) => x.id !== d.id))}><Icon name="x" size={20} /></button>
              )}
            </span>
          </li>
        ))}
      </ol>
      <button className="btn block" onClick={() => setAdding(true)} disabled={busy}>
        <Icon name="plus" size={18} />계좌 추가
      </button>
      {newCount > 0 && <p className="faint" style={{ margin: "8px 0 0" }}>새 계좌는 저장을 누르면 노션 계좌관리DB에 만들어져요.</p>}
      <div className="editor-actions">
        <button className="btn" onClick={cancel} disabled={busy}>취소</button>
        <button className="btn primary" onClick={save} disabled={busy || (!dirty && !newCount)}>
          {busy ? <><span className="spinner-sm" />저장 중…</> : "저장"}
        </button>
      </div>
      {!meta.settingsInNotion && <p className="faint" style={{ margin: "8px 0 0" }}>순서는 이 기기에 저장돼요. 여러 기기에서 같이 쓰려면 NOTION_SETTINGS_PAGE_ID를 설정하세요.</p>}
      {adding && (
        <AddAccountSheet
          taken={draft.map((d) => d.name)}
          onClose={() => setAdding(false)}
          onAdd={(input) => {
            setDraft([...draft, { id: `new-${Date.now()}`, name: input.name, kinds: input.kinds, input }]);
            setAdding(false);
          }}
        />
      )}
    </div>
  );
}

function AddAccountSheet({ taken, onClose, onAdd }: { taken: string[]; onClose: () => void; onAdd: (a: AccountInput) => void }) {
  const { meta } = useApp();
  const uid = useId();
  const [name, setName] = useState("");
  const [kinds, setKinds] = useState<string[]>([]);
  const [description, setDescription] = useState("");
  const [budget, setBudget] = useState(0);
  const [baseDay, setBaseDay] = useState("");
  const [err, setErr] = useState<{ name?: string; day?: string }>({});

  function submit() {
    const n = name.trim();
    const day = baseDay.trim() ? Number(baseDay) : null;
    const e: typeof err = {};
    if (!n) e.name = "계좌 이름을 입력하세요";
    else if (taken.some((x) => x.trim() === n)) e.name = "같은 이름의 계좌가 이미 있어요";
    if (day != null && !(Number.isInteger(day) && day >= 1 && day <= 31)) e.day = "1~31 사이 숫자로 입력하세요";
    setErr(e);
    if (e.name || e.day) {
      document.getElementById(e.name ? `${uid}-name` : `${uid}-day`)?.focus();
      return;
    }
    onAdd({ name: n, kinds, description: description.trim(), budget: budget || null, baseDay: day });
  }

  return (
    <Sheet title="계좌 추가" onClose={onClose}>
      <div className="field">
        <label htmlFor={`${uid}-name`}>계좌 이름</label>
        <input id={`${uid}-name`} className="input" value={name} autoFocus maxLength={100} placeholder="예: 토스뱅크 (생활비)"
          aria-invalid={!!err.name || undefined} aria-describedby={err.name ? `${uid}-name-e` : undefined}
          onChange={(e) => { setName(e.target.value); if (err.name) setErr({ ...err, name: undefined }); }} onKeyDown={(e) => e.key === "Enter" && submit()} />
        <FieldError id={`${uid}-name-e`} msg={err.name} />
      </div>
      {meta.accountKinds.length > 0 && (
        <div className="field">
          <span className="field-label" id={`${uid}-k`}>계좌유형 <span className="faint">(선택 · 여러 개 가능)</span></span>
          <div className="chips" role="group" aria-labelledby={`${uid}-k`}>
            {meta.accountKinds.map((k) => {
              const on = kinds.includes(k);
              return (
                <button key={k} type="button" className="chip" aria-pressed={on} onClick={() => setKinds(on ? kinds.filter((x) => x !== k) : [...kinds, k])}>{k}</button>
              );
            })}
          </div>
        </div>
      )}
      <div className="field">
        <label htmlFor={`${uid}-desc`}>계좌 설명 <span className="faint">(선택)</span></label>
        <input id={`${uid}-desc`} className="input" value={description} maxLength={2000} placeholder="예: 점심·커피용" onChange={(e) => setDescription(e.target.value)} />
      </div>
      <div className="row">
        <div className="field">
          <label htmlFor={`${uid}-budget`}>월 할당예산 <span className="faint">(선택)</span></label>
          <div className="input-wrap">
            <input id={`${uid}-budget`} className="input" inputMode="numeric" autoComplete="off" style={{ paddingRight: 36, textAlign: "right" }}
              value={budget ? budget.toLocaleString("ko-KR") : ""} placeholder="0"
              onChange={(e) => setBudget(Number(e.target.value.replace(/[^\d]/g, "")) || 0)} />
            <span className="suffix" aria-hidden>원</span>
          </div>
        </div>
        <div className="field">
          <label htmlFor={`${uid}-day`}>예산 기준일 <span className="faint">(선택)</span></label>
          <div className="input-wrap">
            <input id={`${uid}-day`} className="input" inputMode="numeric" autoComplete="off" maxLength={2} style={{ paddingRight: 36, textAlign: "right" }}
              value={baseDay} placeholder="예: 17" aria-invalid={!!err.day || undefined} aria-describedby={`${uid}-day-h${err.day ? ` ${uid}-day-e` : ""}`}
              onChange={(e) => { setBaseDay(e.target.value.replace(/[^\d]/g, "")); if (err.day) setErr({ ...err, day: undefined }); }} />
            <span className="suffix" aria-hidden>일</span>
          </div>
          <FieldError id={`${uid}-day-e`} msg={err.day} />
        </div>
      </div>
      <p className="faint" id={`${uid}-day-h`} style={{ marginTop: -6 }}>
        기준일이 17이면 매달 17일부터 다음 달 16일까지를 한 예산 기간으로 봐요. 잔액은 이 계좌로 거래를 기록하면 계산돼요.
      </p>
      <div className="form-actions">
        <button className="btn primary block lg" onClick={submit}>목록에 추가</button>
      </div>
    </Sheet>
  );
}
