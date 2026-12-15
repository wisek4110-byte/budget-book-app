"use client";
// 지출 차트 (앱 '지출 그래프' 탭과 노션 임베드 위젯 공용)
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { num, won } from "@/lib/client";
import type { SpendModel } from "@/lib/spending";
import Icon from "./Icon";

const manwon = (v: number) =>
  v >= 10000 ? `${Math.round(v / 10000)}만` : num(v);

export function SpendPie({
  model,
  month0,
  height = 220,
}: {
  model: SpendModel;
  month0: number;
  height?: number;
}) {
  if (model.pie.length === 0)
    return <div className="empty">이 달의 지출이 없어요</div>;
  const inner = Math.round(height * 0.29),
    outer = Math.round(height * 0.445);
  return (
    <>
      <div
        style={{ position: "relative", height }}
        role="img"
        aria-label={`${month0 + 1}월 카테고리별 지출 원형 그래프. ${model.pie.map((d) => `${d.name} ${Math.round((d.value / model.curTotal) * 100)}%`).join(", ")}`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={model.pie}
              dataKey="value"
              nameKey="name"
              innerRadius={inner}
              outerRadius={outer}
              startAngle={90}
              endAngle={-270}
              stroke="var(--surface)"
              strokeWidth={2}
              isAnimationActive={false}
            >
              {model.pie.map((d) => (
                <Cell key={d.name} fill={d.fill} />
              ))}
            </Pie>
            <Tooltip content={<PieTip total={model.curTotal} />} />
          </PieChart>
        </ResponsiveContainer>
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            pointerEvents: "none",
          }}
        >
          <div className="faint">총 지출</div>
          <div style={{ fontWeight: 800, fontSize: 18 }}>
            {won(model.curTotal)}
          </div>
        </div>
      </div>
      <div className="legend">
        {model.pie.map((d) => (
          <div className="legend-row" key={d.name}>
            <span className="sw" style={{ background: d.fill }} />
            <span>{d.name}</span>
            <span className="v">{won(d.value)}</span>
            <span className="p">
              {Math.round((d.value / model.curTotal) * 100)}%
            </span>
          </div>
        ))}
      </div>
      {model.otherDetail.length > 0 && (
        <p className="faint" style={{ marginBottom: 0 }}>
          기타: {model.otherDetail.join(", ")}
        </p>
      )}
    </>
  );
}

export function SpendBars({
  model,
  height = 260,
}: {
  model: SpendModel;
  height?: number;
}) {
  return (
    <>
      <div
        style={{ height }}
        role="img"
        aria-label={`최근 3개월 지출: ${model.byMonth.map((m) => `${m.label} ${won(m.total as number)}`).join(", ")}`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={model.byMonth}
            margin={{ top: 18, right: 4, left: -8, bottom: 0 }}
            barCategoryGap="28%"
          >
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis
              dataKey="label"
              tickLine={false}
              axisLine={{ stroke: "var(--border)" }}
              tick={{ fill: "var(--text-2)", fontSize: 13 }}
            />
            <YAxis
              tickFormatter={manwon}
              tickLine={false}
              axisLine={false}
              tick={{ fill: "var(--text-3)", fontSize: 11 }}
              width={44}
            />
            <Tooltip
              cursor={{ fill: "var(--surface-2)" }}
              content={<BarTip series={model.series} color={model.color} />}
            />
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
        {model.series.map((s) => (
          <span key={s}>
            <i style={{ background: model.color.get(s) }} />
            {s}
          </span>
        ))}
      </div>
    </>
  );
}

export function MonthDeltas({ model }: { model: SpendModel }) {
  return (
    <div className="stat-row">
      {model.byMonth.slice(1).map((m, i) => {
        const prev = model.byMonth[i].total as number;
        const cur = m.total as number;
        const diff = cur - prev;
        return (
          <div className="stat" key={m.key as string}>
            <div className="faint">
              {m.label} 합계 <span aria-hidden="true">· 전월 대비</span>
            </div>
            <div className="v">{won(cur)}</div>
            <div
              className={`delta ${diff > 0 ? "up" : diff < 0 ? "down" : ""}`}
            >
              <span className="sr-only">전월 대비 </span>
              {diff !== 0 && <Icon name={diff > 0 ? "up" : "down"} size={14} />}
              {diff === 0
                ? "전월과 같음"
                : `${num(Math.abs(diff))}원 ${diff > 0 ? "증가" : "감소"}`}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function PieTip({ active, payload, total }: any) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div className="tooltip">
      <div className="tt">
        <i
          style={{
            display: "inline-block",
            width: 8,
            height: 8,
            borderRadius: 2,
            background: d.fill,
            marginRight: 6,
          }}
        />
        {d.name}
      </div>
      <div className="tr">
        <span>{won(d.value)}</span>
        <span>{Math.round((d.value / total) * 100)}%</span>
      </div>
    </div>
  );
}

function BarTip({ active, payload, label, series, color }: any) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  const items = [...series].reverse().filter((s: string) => row[s] > 0);
  return (
    <div className="tooltip">
      <div className="tt">
        {label} · {won(row.total)}
      </div>
      {items.map((s: string) => (
        <div className="tr" key={s}>
          <span>
            <i style={{ background: color.get(s) }} />
            {s}
          </span>
          <span>{num(row[s])}</span>
        </div>
      ))}
    </div>
  );
}
