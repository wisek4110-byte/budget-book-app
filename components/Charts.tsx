"use client";
import { useEffect, useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { addMonths, api, isSpend, monthRange, nameOf, num, won } from "@/lib/client";
import type { Tx } from "@/lib/types";
import { useApp } from "./AppContext";
import { MonthNav } from "./History";
import Icon from "./Icon";
import { Skeleton } from "./Sheet";

const SLOTS = ["var(--s1)", "var(--s2)", "var(--s3)", "var(--s4)", "var(--s5)", "var(--s6)", "var(--s7)"];
const OTHER = "기타";
const OTHER_COLOR = "var(--sother)";
const MAX_SERIES = SLOTS.length; // 그 이상은 '기타'로 묶음

const manwon = (v: number) => (v >= 10000 ? `${Math.round(v / 10000)}만` : num(v));

export default function Charts() {
  const { meta, version, toast } = useApp();
  const now = new Date();
  const [ym, setYm] = useState({ year: now.getFullYear(), month0: now.getMonth() });
  const [txs, setTxs] = useState<Tx[] | null>(null);
  const [withFixed, setWithFixed] = useState(true);
  const [showTable, setShowTable] = useState(false);

  const months = useMemo(() => [-2, -1, 0].map((d) => addMonths(ym.year, ym.month0, d)), [ym]);

  useEffect(() => {
    setTxs(null);
    const from = monthRange(months[0].year, months[0].month0).from;
    const to = monthRange(months[2].year, months[2].month0).to;
    api<Tx[]>(`/api/transactions?from=${from}&to=${to}`)
      .then(setTxs)
      .catch((e) => toast(e.message, true));
  }, [months, version, toast]);

  const model = useMemo(() => {
    if (!txs) return null;
    const spend = txs.filter((t) => isSpend(t, meta) && !t.excluded && (withFixed || !t.fixed));
    const catOf = (t: Tx) => (t.categoryIds[0] ? nameOf(meta.categories, t.categoryIds[0]) : "미분류");
    const keyOf = (date: string) => date.slice(0, 7);
    const mKeys = months.map((m) => `${m.year}-${String(m.month0 + 1).padStart(2, "0")}`);

    // 3개월 합계 상위 범주에 색을 고정 배정 → 두 차트에서 같은 범주는 같은 색
    const totals = new Map<string, number>();
    for (const t of spend) totals.set(catOf(t), (totals.get(catOf(t)) || 0) + t.amount);
    const ranked = [...totals.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => k);
    const top = ranked.length > MAX_SERIES ? ranked.slice(0, MAX_SERIES - 1) : ranked;
    const color = new Map(top.map((c, i) => [c, SLOTS[i]]));
    const series = [...top, ...(ranked.length > top.length ? [OTHER] : [])];
    color.set(OTHER, OTHER_COLOR);
    const bucket = (c: string) => (color.has(c) && c !== OTHER ? c : OTHER);

    const byMonth = mKeys.map((k, i) => {
      const row: Record<string, number | string> = { key: k, label: `${months[i].month0 + 1}월` };
      let total = 0;
      for (const s of series) row[s] = 0;
      for (const t of spend) {
        if (keyOf(t.date) !== k) continue;
        row[bucket(catOf(t))] = (row[bucket(catOf(t))] as number) + t.amount;
        total += t.amount;
      }
      row.total = total;
      return row;
    });

    const cur = byMonth[2];
    const pie = series
      .map((s) => ({ name: s, value: cur[s] as number, fill: color.get(s)! }))
      .filter((d) => d.value > 0)
      .sort((a, b) => (a.name === OTHER ? 1 : b.name === OTHER ? -1 : b.value - a.value));

    // '기타' 안의 세부 내역 (표용)
    const otherDetail = [...totals.keys()].filter((c) => bucket(c) === OTHER);
    return { byMonth, series, color, pie, curTotal: cur.total as number, otherDetail };
  }, [txs, meta, months, withFixed]);

  const move = (d: number) => setYm(addMonths(ym.year, ym.month0, d));

  return (
    <div className="page">
      <MonthNav ym={ym} isNow={ym.year === now.getFullYear() && ym.month0 === now.getMonth()} onMove={move} onToday={() => setYm({ year: now.getFullYear(), month0: now.getMonth() })} />
      <div className="seg" role="group" aria-label="지출 범위" style={{ marginBottom: 0 }}>
        <button aria-pressed={withFixed} onClick={() => setWithFixed(true)}>고정지출 포함</button>
        <button aria-pressed={!withFixed} onClick={() => setWithFixed(false)}>변동지출만</button>
      </div>

      {!model ? <div className="card"><Skeleton rows={5} /></div> : (
        <>
          <div className="card">
            <h2>{ym.month0 + 1}월 카테고리별 지출 <small>통계 제외 항목 빼고</small></h2>
            {model.pie.length === 0 ? <div className="empty">이 달의 지출이 없어요</div> : (
              <>
                <div style={{ position: "relative", height: 220 }} role="img" aria-label={`${ym.month0 + 1}월 카테고리별 지출 원형 그래프. ${model.pie.map((d) => `${d.name} ${Math.round((d.value / model.curTotal) * 100)}%`).join(", ")}`}>
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={model.pie} dataKey="value" nameKey="name" innerRadius={64} outerRadius={98} startAngle={90} endAngle={-270} stroke="var(--surface)" strokeWidth={2} isAnimationActive={false}>
                        {model.pie.map((d) => <Cell key={d.name} fill={d.fill} />)}
                      </Pie>
                      <Tooltip content={<PieTip total={model.curTotal} />} />
                    </PieChart>
                  </ResponsiveContainer>
                  <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", pointerEvents: "none" }}>
                    <div className="faint">총 지출</div>
                    <div style={{ fontWeight: 800, fontSize: 18 }}>{won(model.curTotal)}</div>
                  </div>
                </div>
                <div className="legend">
                  {model.pie.map((d) => (
                    <div className="legend-row" key={d.name}>
                      <span className="sw" style={{ background: d.fill }} />
                      <span>{d.name}</span>
                      <span className="v">{won(d.value)}</span>
                      <span className="p">{Math.round((d.value / model.curTotal) * 100)}%</span>
                    </div>
                  ))}
                </div>
                {model.otherDetail.length > 0 && <p className="faint" style={{ marginBottom: 0 }}>기타: {model.otherDetail.join(", ")}</p>}
              </>
            )}
          </div>

          <div className="card">
            <h2>최근 3개월 지출 추이 <button className="btn small" aria-pressed={showTable} onClick={() => setShowTable(!showTable)}>{showTable ? "차트로 보기" : "표로 보기"}</button></h2>
            {showTable ? (
              <table className="data">
                <caption className="sr-only">최근 3개월 카테고리별 지출(원)</caption>
                <thead>
                  <tr><th scope="col">카테고리</th>{model.byMonth.map((m) => <th scope="col" key={m.key as string}>{m.label}</th>)}</tr>
                </thead>
                <tbody>
                  {model.series.map((s) => (
                    <tr key={s}><th scope="row">{s}</th>{model.byMonth.map((m) => <td key={m.key as string}>{num(m[s] as number)}</td>)}</tr>
                  ))}
                  <tr><th scope="row"><b>합계</b></th>{model.byMonth.map((m) => <td key={m.key as string}><b>{num(m.total as number)}</b></td>)}</tr>
                </tbody>
              </table>
            ) : (
              <>
                <div style={{ height: 260 }} role="img" aria-label={`최근 3개월 지출: ${model.byMonth.map((m) => `${m.label} ${won(m.total as number)}`).join(", ")}. 자세한 숫자는 표로 보기`}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={model.byMonth} margin={{ top: 18, right: 4, left: -8, bottom: 0 }} barCategoryGap="28%">
                      <CartesianGrid vertical={false} stroke="var(--border)" />
                      <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: "var(--border)" }} tick={{ fill: "var(--text-2)", fontSize: 13 }} />
                      <YAxis tickFormatter={manwon} tickLine={false} axisLine={false} tick={{ fill: "var(--text-3)", fontSize: 11 }} width={44} />
                      <Tooltip cursor={{ fill: "var(--surface-2)" }} content={<BarTip series={model.series} color={model.color} />} />
                      {model.series.map((s, i) => (
                        <Bar
                          key={s}
                          dataKey={s}
                          stackId="a"
                          fill={model.color.get(s)}
                          stroke="var(--surface)"
                          strokeWidth={2}
                          radius={i === model.series.length - 1 ? [4, 4, 0, 0] : 0}
                          isAnimationActive={false}
                        />
                      ))}
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <div className="legend-inline">
                  {model.series.map((s) => <span key={s}><i style={{ background: model.color.get(s) }} />{s}</span>)}
                </div>
                <div className="stat-row">
                  {model.byMonth.slice(1).map((m, i) => {
                    const prev = model.byMonth[i].total as number;
                    const cur = m.total as number;
                    const diff = cur - prev;
                    return (
                      <div className="stat" key={m.key as string}>
                        <div className="faint">{m.label} 합계 <span aria-hidden="true">· 전월 대비</span></div>
                        <div className="v">{won(cur)}</div>
                        <div className={`delta ${diff > 0 ? "up" : diff < 0 ? "down" : ""}`}>
                          <span className="sr-only">전월 대비 </span>
                          {diff !== 0 && <Icon name={diff > 0 ? "up" : "down"} size={14} />}
                          {diff === 0 ? "전월과 같음" : `${num(Math.abs(diff))}원 ${diff > 0 ? "증가" : "감소"}`}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function PieTip({ active, payload, total }: any) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div className="tooltip">
      <div className="tt"><i style={{ display: "inline-block", width: 8, height: 8, borderRadius: 2, background: d.fill, marginRight: 6 }} />{d.name}</div>
      <div className="tr"><span>{won(d.value)}</span><span>{Math.round((d.value / total) * 100)}%</span></div>
    </div>
  );
}

function BarTip({ active, payload, label, series, color }: any) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  const items = [...series].reverse().filter((s: string) => row[s] > 0);
  return (
    <div className="tooltip">
      <div className="tt">{label} · {won(row.total)}</div>
      {items.map((s: string) => (
        <div className="tr" key={s}><span><i style={{ background: color.get(s) }} />{s}</span><span>{num(row[s])}</span></div>
      ))}
    </div>
  );
}
