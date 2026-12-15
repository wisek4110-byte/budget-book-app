"use client";
// 노션 임베드용 지출 위젯: /embed?key=EMBED_KEY[&theme=light|dark][&tab=month|trend][&fixed=0]
// theme을 주소에 넣으면 그 값이 우선(노션 테마를 기기 설정과 다르게 쓰는 경우). 없으면 위젯에서 고른 값 → 기기 설정
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Icon from "@/components/Icon";
import { MonthDeltas, SpendBars, SpendPie } from "@/components/SpendCharts";
import { won } from "@/lib/client";
import { buildSpending, ymKey, type SpendRow, type YM } from "@/lib/spending";

type Theme = "light" | "dark";
type Tab = "month" | "trend";
type Data = { months: YM[]; rows: SpendRow[]; demo: boolean; updatedAt: string };
const THEME_KEY = "bb-embed-theme";
const REFRESH_MS = 5 * 60_000;

export default function EmbedPage() {
  const [ready, setReady] = useState(false);
  const [key, setKey] = useState("");
  const [theme, setTheme] = useState<Theme>("light");
  const [tab, setTab] = useState<Tab>("month");
  const [withFixed, setWithFixed] = useState(true);
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const [size, setSize] = useState({ w: 360, h: 480, top: 150 });
  const loadedAt = useRef(0);
  const pinned = useRef(false); // 위젯에서 직접 고르면 기기 설정 변화는 무시

  // 주소 옵션 읽기. 테마는 layout의 스크립트가 그리기 전에 html[data-theme]에 정해 둔 값을 이어받는다
  useLayoutEffect(() => {
    const q = new URLSearchParams(location.search);
    setKey(q.get("key") || "");
    const d = document.documentElement;
    d.classList.add("embed-doc");
    setTheme(d.dataset.theme === "dark" ? "dark" : "light");
    if (q.get("tab") === "trend") setTab("trend");
    if (q.get("fixed") === "0") setWithFixed(false);
    setReady(true);
  }, []);

  // 테마 → html[data-theme] (색 + color-scheme을 함께 바꿔 노션 안에서 배경이 투명하게 유지되도록)
  useLayoutEffect(() => {
    if (ready) document.documentElement.dataset.theme = theme;
  }, [ready, theme]);

  // 주소나 저장값으로 고정하지 않았다면 기기의 밝은/어두운 모드 전환을 바로 따라감
  useEffect(() => {
    const q = new URLSearchParams(location.search).get("theme");
    let saved: string | null = null;
    try { saved = localStorage.getItem(THEME_KEY); } catch {}
    if (q === "light" || q === "dark" || saved === "light" || saved === "dark") return;
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const on = () => { if (!pinned.current) setTheme(mq.matches ? "dark" : "light"); };
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

  // 노션에서 위젯 크기를 바꾸면 차트도 맞춤
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const fit = () =>
      setSize({ w: el.clientWidth, h: window.innerHeight, top: panelRef.current ? panelRef.current.getBoundingClientRect().top + window.scrollY : 150 });
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    const controls = el.querySelector(".em-controls");
    if (controls) ro.observe(controls); // 탭·버튼이 두 줄로 접히면 다시 계산
    window.addEventListener("resize", fit);
    return () => { ro.disconnect(); window.removeEventListener("resize", fit); };
  }, [ready, !!data]);

  const load = useCallback(async (fresh = false) => {
    setLoading(true);
    try {
      const now = new Date();
      const ym = ymKey({ year: now.getFullYear(), month0: now.getMonth() });
      const res = await fetch(`/api/embed/spending?key=${encodeURIComponent(key)}&ym=${ym}${fresh ? "&fresh=1" : ""}`, { cache: "no-store" });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || `불러오지 못했어요 (${res.status})`);
      setData(j);
      setError("");
      loadedAt.current = Date.now();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [key]);

  useEffect(() => {
    if (!ready) return;
    load();
    const onVis = () => { if (document.visibilityState === "visible" && Date.now() - loadedAt.current > REFRESH_MS) load(); };
    document.addEventListener("visibilitychange", onVis);
    const t = setInterval(() => document.visibilityState === "visible" && load(), REFRESH_MS);
    return () => { document.removeEventListener("visibilitychange", onVis); clearInterval(t); };
  }, [ready, load]);

  const model = useMemo(() => (data ? buildSpending(data.rows, data.months, withFixed) : null), [data, withFixed]);
  const month = data?.months[data.months.length - 1];

  const toggleTheme = () => {
    const next: Theme = theme === "dark" ? "light" : "dark";
    pinned.current = true;
    setTheme(next);
    try { localStorage.setItem(THEME_KEY, next); } catch {}
  };

  // 크기별 배치: 넓으면 원형그래프와 범례를 나란히, 좁으면 위아래.
  // 차트 높이 = 위젯 높이 − (제목·탭이 차지한 높이) − 범례·합계·아래 글씨 몫
  const wide = size.w >= 520;
  const avail = size.h - size.top - 34; // 34 = 아래 '기준 시각' 줄 + 여백
  const n = model?.pie.length || 6;
  const legendH = n * 30 + (model?.otherDetail.length ? 26 : 0);
  const pieH = Math.round(
    Math.max(140, wide ? Math.min(300, avail - 10 - (model?.otherDetail.length ? 30 : 0), size.w * 0.42) : Math.min(260, size.w * 0.66, avail - legendH - 12))
  );
  const legendLines = Math.ceil(((model?.series.length || 6) * 100) / Math.max(200, size.w - 24));
  const barH = Math.round(Math.max(140, Math.min(360, avail - legendLines * 24 - 104)));

  const onTabKey = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const next: Tab = tab === "month" ? "trend" : "month";
    setTab(next);
    document.getElementById(`em-tab-${next}`)?.focus();
  };

  return (
    <div ref={rootRef} className={`embed ${wide ? "wide" : ""} ${size.h < 520 ? "tight" : ""}`}>
      <header className="em-head">
        <div className="em-title">
          <span className="em-label">{month ? `${month.month0 + 1}월 지출` : "지출"}{data?.demo && <span className="em-demo">데모</span>}</span>
          <span className="em-total">{model ? won(model.curTotal) : "—"}</span>
        </div>
        <div className="em-tools">
          <button className="em-icon" onClick={toggleTheme} aria-label={theme === "dark" ? "밝은 화면으로 전환" : "어두운 화면으로 전환"} title={theme === "dark" ? "밝게" : "어둡게"}>
            <Icon name={theme === "dark" ? "sun" : "moon"} size={18} />
          </button>
          <button className="em-icon" onClick={() => load(true)} disabled={loading} aria-label="새로고침" title="새로고침">
            <Icon name="refresh" size={18} className={loading ? "spin" : undefined} />
          </button>
        </div>
      </header>

      <div className="em-controls">
        <div className="em-tabs" role="tablist" aria-label="지출 그래프 종류" onKeyDown={onTabKey}>
          {([["month", "이번 달"], ["trend", "최근 3개월"]] as [Tab, string][]).map(([k, l]) => (
            <button key={k} id={`em-tab-${k}`} role="tab" aria-selected={tab === k} aria-controls="em-panel" tabIndex={tab === k ? 0 : -1} onClick={() => setTab(k)}>
              {l}
            </button>
          ))}
        </div>
        <div className="em-seg" role="group" aria-label="고정지출">
          <button aria-pressed={withFixed} onClick={() => setWithFixed(true)}>고정지출 포함</button>
          <button aria-pressed={!withFixed} onClick={() => setWithFixed(false)}>고정지출 제외</button>
        </div>
      </div>

      <section ref={panelRef} id="em-panel" role="tabpanel" aria-labelledby={`em-tab-${tab}`} className="em-panel">
        {error ? (
          <div className="em-msg" role="alert">
            <Icon name="alert" />
            <p>{error}</p>
            {!key && <p className="em-sub">노션 임베드 주소 끝에 <code>?key=EMBED_KEY값</code>을 붙여 주세요.</p>}
            <button className="em-btn" onClick={() => load(true)}>다시 시도</button>
          </div>
        ) : !model || !month ? (
          <div className="em-skel" aria-label="불러오는 중"><span /><span /><span /></div>
        ) : tab === "month" ? (
          <div className={`em-pie ${wide ? "wide" : ""}`}>
            <SpendPie model={model} month0={month.month0} height={pieH} />
          </div>
        ) : (
          <div className="em-bars">
            <SpendBars model={model} height={barH} />
            <MonthDeltas model={model} />
          </div>
        )}
      </section>

      {data && !error && (
        <footer className="em-foot">
          통계 제외 항목 빼고 · {new Date(data.updatedAt).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" })} 기준
        </footer>
      )}
    </div>
  );
}
