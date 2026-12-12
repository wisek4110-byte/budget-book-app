"use client";
import { useEffect, useState } from "react";
import { api, num, today, won } from "@/lib/client";
import type { Balance } from "@/lib/types";
import { useApp } from "./AppContext";
import Icon from "./Icon";
import { Skeleton } from "./Sheet";

function daysBetween(a: string, b: string) {
  return Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
}

export default function Accounts() {
  const { version, toast } = useApp();
  const [list, setList] = useState<Balance[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const t = today();

  useEffect(() => {
    api<Balance[]>(`/api/balances?today=${t}`)
      .then(setList)
      .catch((e) => toast(e.message, true));
  }, [version, t, toast]);

  if (!list) return <div className="page"><div className="card"><Skeleton rows={2} /></div><div className="card"><Skeleton rows={4} /></div></div>;

  const total = list.reduce((s, a) => s + a.balance, 0);
  const budgeted = list.filter((a) => a.budget && a.baseDay);
  const totalBudget = budgeted.reduce((s, a) => s + (a.budget || 0), 0);
  const totalSpent = budgeted.reduce((s, a) => s + a.periodSpent, 0);

  return (
    <div className="page">
      <div className="card">
        <div className="hero-label">전체 계좌 잔액</div>
        <div className="hero-num">{won(total)}</div>
        {totalBudget > 0 && (
          <div className="stat-row">
            <div className="stat"><div className="faint">이번 기간 예산</div><div className="v">{won(totalBudget)}</div></div>
            <div className="stat"><div className="faint">남은 예산</div><div className={`v ${totalBudget - totalSpent < 0 ? "amt expense" : ""}`}>{won(totalBudget - totalSpent)}</div></div>
          </div>
        )}
      </div>

      {list.map((a) => {
        const hasBudget = !!(a.budget && a.baseDay && a.periodStart && a.periodEnd);
        const ratio = hasBudget ? a.periodSpent / (a.budget as number) : 0;
        const left = hasBudget ? (a.budget as number) - a.periodSpent : 0;
        const daysLeft = hasBudget ? daysBetween(t, a.periodEnd!) + 1 : 0;
        const status = ratio > 1 ? "over" : ratio > 0.85 ? "warn" : "ok";
        const hasDetail = !!(a.briefing || a.description);
        const Tag = hasDetail ? "button" : "div";
        return (
          <Tag
            key={a.id}
            className="card acc"
            {...(hasDetail ? { type: "button" as const, "aria-expanded": open === a.id, onClick: () => setOpen(open === a.id ? null : a.id) } : {})}
          >
            <span className="acc-head">
              <span className="acc-title">
                <span className="acc-name">
                  {a.name}
                  {hasBudget && <span className={`status ${status}`}>{status === "over" ? "초과" : status === "warn" ? "주의" : "여유"}</span>}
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
            {open === a.id && (
              <>
                {a.briefing && <span className="briefing">{a.briefing}</span>}
                {a.description && <span className="briefing">{a.description}</span>}
              </>
            )}
          </Tag>
        );
      })}
      <p className="faint" style={{ textAlign: "center" }}>잔액 = 노션 &apos;계산용 금액&apos; 합계 · 예산 사용 = 기준일부터의 지출 합계 · 카드를 누르면 설명 보기</p>
    </div>
  );
}
