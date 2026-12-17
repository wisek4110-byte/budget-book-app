"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Accounts from "@/components/Accounts";
import { AppCtx, useRecorder, useSettingsLoader, useToast } from "@/components/AppContext";
import Charts from "@/components/Charts";
import History from "@/components/History";
import Home from "@/components/Home";
import Icon, { type IconName } from "@/components/Icon";
import SettingsView from "@/components/SettingsView";
import { useBackClose } from "@/components/Sheet";
import { EditTxSheet, NewTxSheet } from "@/components/TxForm";
import { useSwipeTabs } from "@/components/useSwipeTabs";
import { orderAccounts } from "@/lib/accounts";
import { AuthError, api, setKey } from "@/lib/client";
import type { Meta, Tx } from "@/lib/types";

type Tab = "home" | "history" | "accounts" | "charts";
const TABS: { id: Tab; label: string; icon: IconName; title: string }[] = [
  { id: "home", label: "홈", icon: "home", title: "가계부" },
  { id: "history", label: "거래기록", icon: "list", title: "거래기록" },
  { id: "accounts", label: "계좌·예산", icon: "wallet", title: "계좌 잔액 · 예산" },
  { id: "charts", label: "지출그래프", icon: "pie", title: "지출 그래프" },
];
const isTab = (s: string | null): s is Tab => !!s && TABS.some((t) => t.id === s);

export default function Page() {
  const [meta, setMeta] = useState<Meta | null>(null);
  const [needLogin, setNeedLogin] = useState(false);
  const [loadErr, setLoadErr] = useState("");
  const [tab, setTab] = useState<Tab>("home");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const settingsDirty = useRef(false);
  const closeSettings = useCallback(() => {
    if (settingsDirty.current && !confirm("저장하지 않은 설정 변경이 있어요. 버리고 나갈까요?")) return false;
    settingsDirty.current = false;
    setSettingsOpen(false);
    return true;
  }, []);
  const [version, setVersion] = useState(0);
  const [editing, setEditing] = useState<Tx | null>(null);
  const [creating, setCreating] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [online, setOnline] = useState(true);
  const { toast, show, hide } = useToast();
  const { settings, save } = useSettingsLoader(meta);
  const bump = useCallback(() => setVersion((v) => v + 1), []);
  const record = useRecorder(show, bump);

  const loadMeta = useCallback((refresh = false) => {
    setLoadErr("");
    return api<Meta>(`/api/meta${refresh ? "?refresh=1" : ""}`)
      .then((m) => {
        setMeta(m);
        setNeedLogin(false);
      })
      .catch((e) => (e instanceof AuthError ? setNeedLogin(true) : setLoadErr(e.message)));
  }, []);
  useEffect(() => {
    loadMeta();
  }, [loadMeta]);

  // 탭은 주소(#history 등)에 남겨 새로고침·바로가기에도 유지
  useEffect(() => {
    const fromHash = window.location.hash.slice(1);
    const saved = localStorage.getItem("bb-tab");
    if (isTab(fromHash)) setTab(fromHash);
    else if (isTab(saved)) setTab(saved);
  }, []);

  useEffect(() => {
    const up = () => setOnline(navigator.onLine);
    up();
    window.addEventListener("online", up);
    window.addEventListener("offline", up);
    return () => {
      window.removeEventListener("online", up);
      window.removeEventListener("offline", up);
    };
  }, []);

  const [dir, setDir] = useState<"from-right" | "from-left" | "">("");
  const go = (t: Tab) => {
    if (settingsOpen && !closeSettings()) return;
    const from = TABS.findIndex((x) => x.id === tab);
    const to = TABS.findIndex((x) => x.id === t);
    setDir(to > from ? "from-right" : to < from ? "from-left" : "");
    setTab(t);
    setSettingsOpen(false);
    localStorage.setItem("bb-tab", t);
    const setHash = () => window.history.replaceState(window.history.state, "", `#${t}`);
    if (settingsOpen) setTimeout(setHash, 80); // 설정 닫힘(history.back) 후에 반영
    else setHash();
    window.scrollTo({ top: 0 });
  };

  const idx = TABS.findIndex((x) => x.id === tab);
  const swipeRef = useSwipeTabs({
    ready: !!meta && !!settings,
    enabled: !settingsOpen && !creating && !editing,
    canPrev: idx > 0,
    canNext: idx < TABS.length - 1,
    onPrev: () => go(TABS[idx - 1].id),
    onNext: () => go(TABS[idx + 1].id),
  });
  useBackClose(settingsOpen, closeSettings);

  // 스와이프 기능 안내 (처음 한 번)
  useEffect(() => {
    if (!meta || !settings || localStorage.getItem("bb-swipe-hint")) return;
    if (!window.matchMedia("(pointer: coarse)").matches) return;
    const t = setTimeout(() => {
      show("화면을 좌우로 밀어도 탭을 옮길 수 있어요");
      localStorage.setItem("bb-swipe-hint", "1");
    }, 1200);
    return () => clearTimeout(t);
  }, [meta, settings, show]);

  // 계좌는 '계좌·예산 → 편집'에서 정한 순서로 모든 화면(입력 폼 포함)에 보여줌
  const orderedMeta = useMemo(
    () => (meta && settings ? { ...meta, accounts: orderAccounts(meta.accounts, settings.accountOrder) } : null),
    [meta, settings]
  );
  // 화면 전체 오류로 바꾸지 않고, 실패하면 부른 쪽에서 알림
  const reloadMeta = useCallback(async () => {
    setMeta(await api<Meta>("/api/meta?refresh=1"));
  }, []);
  const ctx = useMemo(
    () =>
      orderedMeta && settings
        ? { meta: orderedMeta, settings, saveSettings: save, toast: show, record, version, bump, editTx: setEditing, newTx: () => setCreating(true), reloadMeta }
        : null,
    [orderedMeta, settings, save, show, record, version, bump, reloadMeta]
  );

  async function refresh() {
    setRefreshing(true);
    await loadMeta(true);
    bump();
    setTimeout(() => setRefreshing(false), 400);
  }

  if (needLogin) return <Login onDone={() => loadMeta()} />;
  if (loadErr)
    return (
      <main className="app"><div className="page" style={{ paddingTop: 60 }}>
        <div className="card" role="alert">
          <h2>노션 연결 오류</h2>
          <p className="err-text">{loadErr}</p>
          <p className="faint">환경변수(NOTION_TOKEN, DB ID)와 노션 통합 연결을 확인하세요.</p>
          <button className="btn primary block" onClick={() => loadMeta(true)}><Icon name="refresh" size={18} />다시 시도</button>
        </div>
      </div></main>
    );
  if (!ctx) return <div className="app" aria-busy="true"><div className="spinner" style={{ marginTop: 120 }} role="status" aria-label="불러오는 중" /></div>;

  const current = TABS[idx];
  return (
    <AppCtx.Provider value={ctx}>
      <div className="app">
        <a className="skip-link" href="#main">본문으로 건너뛰기</a>
        <header className="topbar">
          {settingsOpen ? (
            <h1 style={{ display: "flex", alignItems: "center", gap: 2, marginLeft: -10 }}>
              <button className="icon-btn" aria-label="뒤로" onClick={closeSettings}><Icon name="back" /></button>
              설정
            </h1>
          ) : <h1>{current.title}</h1>}
          <div className="topbar-actions">
            <button className="icon-btn" aria-label="새로고침" onClick={refresh} disabled={refreshing}>
              <Icon name="refresh" className={refreshing ? "spin" : undefined} />
            </button>
            {!settingsOpen && <button className="icon-btn" aria-label="가계부 입력하기" onClick={() => setCreating(true)}><Icon name="plus" /></button>}
            <button className={`icon-btn ${settingsOpen ? "on" : ""}`} aria-label="설정" aria-pressed={settingsOpen} onClick={() => (settingsOpen ? closeSettings() : setSettingsOpen(true))}>
              <Icon name="settings" />
            </button>
          </div>
        </header>

        {(!online || (meta!.demo && !settingsOpen)) && (
          <div style={{ padding: "0 16px 8px", display: "flex", flexDirection: "column", gap: 8 }}>
            {!online && <div className="banner warn" role="status"><Icon name="wifiOff" size={18} />인터넷 연결이 끊겼어요. 연결되면 다시 기록할 수 있어요.</div>}
            {meta!.demo && !settingsOpen && <div className="banner"><Icon name="alert" size={18} />데모 모드 — NOTION_TOKEN이 없어 임의로 만든 예시 데이터를 보여줍니다.</div>}
          </div>
        )}

        <main id="main">
          {settingsOpen ? <SettingsView onDirty={(d) => (settingsDirty.current = d)} /> : (
            <div ref={swipeRef} className="swipe-area">
              <div key={tab} className={`tab-pane ${dir}`}>
                {tab === "home" && <Home />}
                {tab === "history" && <History />}
                {tab === "accounts" && <Accounts />}
                {tab === "charts" && <Charts />}
              </div>
            </div>
          )}
        </main>

        <nav className="tabbar" aria-label="주 메뉴">
          <div className="tabbar-inner">
            {TABS.map((t) => {
              const on = tab === t.id && !settingsOpen;
              return (
                <button key={t.id} className={`tab ${on ? "on" : ""}`} aria-current={on ? "page" : undefined} onClick={() => go(t.id)}>
                  <span className="pill"><Icon name={t.icon} size={22} stroke={on ? 2.3 : 2} /></span>
                  {t.label}
                </button>
              );
            })}
          </div>
        </nav>

        {creating && <NewTxSheet onClose={() => setCreating(false)} />}
        {editing && <EditTxSheet tx={editing} onClose={() => setEditing(null)} />}
        <div aria-live="polite" aria-atomic="true">
          {toast && (
            <div key={toast.id} className={`toast ${toast.err ? "err" : ""}`} role={toast.err ? "alert" : "status"}>
              <span className="ic"><Icon name={toast.err ? "alert" : "check"} size={18} /></span>
              <span className="msg">{toast.msg}</span>
              {toast.action && (
                <button className="act" onClick={() => { const a = toast.action!; hide(); a.onClick(); }}>
                  <Icon name="undo" size={16} />{toast.action.label}
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </AppCtx.Provider>
  );
}

function Login({ onDone }: { onDone: () => void }) {
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!pw) return setErr("비밀번호를 입력하세요");
    setBusy(true);
    setKey(pw);
    try {
      await api("/api/auth");
      onDone();
    } catch {
      setErr("비밀번호가 맞지 않아요");
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="app">
      <form className="page" style={{ paddingTop: 100 }} onSubmit={submit} noValidate>
        <div className="card">
          <h1 style={{ fontSize: "1.25rem", margin: "0 0 16px" }}>가계부</h1>
          <div className="field">
            <label htmlFor="pw">앱 비밀번호</label>
            <input
              id="pw"
              className="input"
              type="password"
              autoComplete="current-password"
              autoFocus
              value={pw}
              aria-invalid={!!err || undefined}
              aria-describedby={err ? "pw-err" : undefined}
              onChange={(e) => { setPw(e.target.value); setErr(""); }}
            />
            {err && <div className="field-error" id="pw-err" role="alert"><Icon name="alert" size={15} />{err}</div>}
          </div>
          <button className="btn primary block lg" disabled={busy}>{busy ? <span className="spinner-sm" /> : null}들어가기</button>
        </div>
      </form>
    </main>
  );
}
