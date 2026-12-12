"use client";
import { useCallback, useEffect, useState } from "react";
import Accounts from "@/components/Accounts";
import { AppCtx, useSettingsLoader, useToast } from "@/components/AppContext";
import Charts from "@/components/Charts";
import History from "@/components/History";
import Home from "@/components/Home";
import SettingsView from "@/components/SettingsView";
import { EditTxSheet, NewTxSheet } from "@/components/TxForm";
import { useSwipeTabs } from "@/components/useSwipeTabs";
import { AuthError, api, setKey } from "@/lib/client";
import type { Meta, Tx } from "@/lib/types";

type Tab = "home" | "history" | "accounts" | "charts";
const TABS: { id: Tab; label: string; icon: string; title: string }[] = [
  { id: "home", label: "홈", icon: "🏠", title: "가계부" },
  { id: "history", label: "거래기록", icon: "📒", title: "거래기록" },
  { id: "accounts", label: "계좌·예산", icon: "🏦", title: "계좌 잔액 · 예산" },
  { id: "charts", label: "지출그래프", icon: "📊", title: "지출 그래프" },
];

export default function Page() {
  const [meta, setMeta] = useState<Meta | null>(null);
  const [needLogin, setNeedLogin] = useState(false);
  const [loadErr, setLoadErr] = useState("");
  const [tab, setTab] = useState<Tab>("home");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [version, setVersion] = useState(0);
  const [editing, setEditing] = useState<Tx | null>(null);
  const [creating, setCreating] = useState(false);
  const { toast, show } = useToast();
  const { settings, save } = useSettingsLoader(meta);

  const loadMeta = useCallback((refresh = false) => {
    setLoadErr("");
    api<Meta>(`/api/meta${refresh ? "?refresh=1" : ""}`)
      .then((m) => {
        setMeta(m);
        setNeedLogin(false);
      })
      .catch((e) => (e instanceof AuthError ? setNeedLogin(true) : setLoadErr(e.message)));
  }, []);
  useEffect(() => loadMeta(), [loadMeta]);
  useEffect(() => {
    const saved = localStorage.getItem("bb-tab") as Tab | null;
    if (saved && TABS.some((t) => t.id === saved)) setTab(saved);
  }, []);
  const [dir, setDir] = useState<"from-right" | "from-left" | "">("");
  const go = (t: Tab) => {
    const from = TABS.findIndex((x) => x.id === tab);
    const to = TABS.findIndex((x) => x.id === t);
    setDir(to > from ? "from-right" : to < from ? "from-left" : "");
    setTab(t);
    setSettingsOpen(false);
    localStorage.setItem("bb-tab", t);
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

  if (needLogin) return <Login onDone={() => loadMeta()} />;
  if (loadErr)
    return (
      <div className="app"><div className="page" style={{ paddingTop: 60 }}>
        <div className="card"><h2>노션 연결 오류</h2><p className="err-text">{loadErr}</p>
          <p className="faint">환경변수(NOTION_TOKEN, DB ID)와 노션 통합 연결을 확인하세요.</p>
          <button className="btn primary block" onClick={() => loadMeta(true)}>다시 시도</button></div>
      </div></div>
    );
  if (!meta || !settings) return <div className="app"><div className="spinner" style={{ marginTop: 120 }} /></div>;

  const current = TABS.find((t) => t.id === tab)!;
  return (
    <AppCtx.Provider
      value={{
        meta, settings, saveSettings: save, toast: show, version,
        bump: () => setVersion((v) => v + 1),
        editTx: setEditing,
        newTx: () => setCreating(true),
      }}
    >
      <div className="app">
        <header className="topbar">
          <h1>{settingsOpen ? "설정" : current.title}</h1>
          <div>
            <button className="icon-btn" aria-label="새로고침" onClick={() => { loadMeta(true); setVersion((v) => v + 1); }}>↻</button>
            {!settingsOpen && <button className="icon-btn" aria-label="입력" onClick={() => setCreating(true)}>＋</button>}
            <button className="icon-btn" aria-label="설정" onClick={() => setSettingsOpen(!settingsOpen)}>⚙️</button>
          </div>
        </header>
        {meta.demo && !settingsOpen && (
          <div style={{ padding: "0 16px 8px" }}><div className="banner">데모 모드 — NOTION_TOKEN이 없어 임의로 만든 예시 데이터를 보여줍니다.</div></div>
        )}
        {settingsOpen ? <SettingsView onClose={() => setSettingsOpen(false)} /> : (
          <div ref={swipeRef} className="swipe-area">
            <div key={tab} className={`tab-pane ${dir}`}>
              {tab === "home" && <Home />}
              {tab === "history" && <History />}
              {tab === "accounts" && <Accounts />}
              {tab === "charts" && <Charts />}
            </div>
          </div>
        )}
        <nav className="tabbar">
          <div className="tabbar-inner">
            {TABS.map((t) => (
              <button key={t.id} className={`tab ${tab === t.id && !settingsOpen ? "on" : ""}`} onClick={() => go(t.id)}>
                <span className="ic">{t.icon}</span>
                {t.label}
              </button>
            ))}
          </div>
        </nav>
        {creating && <NewTxSheet onClose={() => setCreating(false)} />}
        {editing && <EditTxSheet tx={editing} onClose={() => setEditing(null)} />}
        {toast && <div className={`toast ${toast.err ? "err" : ""}`} role="status">{toast.msg}</div>}
      </div>
    </AppCtx.Provider>
  );
}

function Login({ onDone }: { onDone: () => void }) {
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setKey(pw);
    try {
      await api("/api/auth");
      onDone();
    } catch {
      setErr("비밀번호가 맞지 않아요");
    }
  }
  return (
    <div className="app">
      <form className="page" style={{ paddingTop: 100 }} onSubmit={submit}>
        <div className="card">
          <h2>🐷 가계부</h2>
          <div className="field">
            <label>앱 비밀번호</label>
            <input className="input" type="password" autoFocus value={pw} onChange={(e) => setPw(e.target.value)} />
          </div>
          {err && <p className="err-text">{err}</p>}
          <button className="btn primary block">들어가기</button>
        </div>
      </form>
    </div>
  );
}
