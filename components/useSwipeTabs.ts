"use client";
import { useEffect, useRef } from "react";

// 좌우 스와이프로 탭 이동. 일부러 둔감하게 설정:
//  - 화면 가장자리(시스템 뒤로가기 제스처 영역)에서 시작한 스와이프는 무시
//  - 처음 움직임이 세로면(스크롤) 그 터치는 끝까지 무시
//  - 화면 너비의 28% 이상(최소 110px) 가로로 밀고, 가로가 세로의 2.2배 이상일 때만 넘어감
//  - 빠르게 휙 넘기는 경우는 0.7px/ms 이상 + 거리 70px 이상이면 인정
const EDGE = 28;
const LOCK = 14; // 방향 판정 시작 거리
const DIST_RATIO = 0.28;
const DIST_MIN = 110;
const AXIS_RATIO = 2.2;
const FLICK_V = 0.7;
const FLICK_MIN = 70;

const IGNORE = "input, textarea, select, [contenteditable], [data-noswipe], .sheet, .backdrop";

export function useSwipeTabs(opts: { ready: boolean; enabled: boolean; canPrev: boolean; canNext: boolean; onPrev: () => void; onNext: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const o = useRef(opts);
  o.current = opts;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let sx = 0, sy = 0, st = 0, dx = 0, dy = 0;
    let state: "idle" | "pending" | "horizontal" | "ignored" = "idle";

    const setX = (x: number, animate = false) => {
      if (reduce) return;
      el.style.transition = animate ? "transform .22s ease-out, opacity .22s ease-out" : "none";
      el.style.transform = x ? `translateX(${x}px)` : "";
      el.style.opacity = x ? String(1 - Math.min(Math.abs(x) / 400, 0.35)) : "";
    };

    const start = (e: TouchEvent) => {
      if (!o.current.enabled || e.touches.length !== 1) return (state = "ignored");
      const t = e.touches[0];
      const w = window.innerWidth;
      if (t.clientX < EDGE || t.clientX > w - EDGE || (e.target as Element)?.closest?.(IGNORE)) return (state = "ignored");
      sx = t.clientX;
      sy = t.clientY;
      st = performance.now();
      dx = 0;
      dy = 0;
      state = "pending";
    };

    const move = (e: TouchEvent) => {
      if (state === "idle" || state === "ignored") return;
      const t = e.touches[0];
      const mx = t.clientX - sx;
      const my = t.clientY - sy;
      if (state === "pending") {
        if (Math.abs(mx) < LOCK && Math.abs(my) < LOCK) return;
        state = Math.abs(mx) > Math.abs(my) * 1.5 ? "horizontal" : "ignored";
        if (state === "ignored") return;
      }
      dx = mx;
      dy = my;
      // 이동 불가 방향은 고무줄처럼 조금만 끌림, 가능 방향도 손가락의 40%만 따라감 → 묵직한 느낌
      const blocked = (dx > 0 && !o.current.canPrev) || (dx < 0 && !o.current.canNext);
      setX(dx * (blocked ? 0.12 : 0.4));
    };

    const end = () => {
      if (state !== "horizontal") {
        state = "idle";
        return;
      }
      state = "idle";
      const dt = Math.max(performance.now() - st, 1);
      const adx = Math.abs(dx);
      const straight = adx >= Math.abs(dy) * AXIS_RATIO;
      const far = adx >= Math.max(window.innerWidth * DIST_RATIO, DIST_MIN);
      const flick = adx >= FLICK_MIN && adx / dt >= FLICK_V;
      setX(0, true);
      if (!straight || (!far && !flick)) return;
      if (dx < 0 && o.current.canNext) o.current.onNext();
      if (dx > 0 && o.current.canPrev) o.current.onPrev();
    };

    // 세로 성분을 판정하려면 이동량이 필요 → 가로 판정 전엔 기본 스크롤을 막지 않음(passive)
    el.addEventListener("touchstart", start, { passive: true });
    el.addEventListener("touchmove", move, { passive: true });
    el.addEventListener("touchend", end);
    el.addEventListener("touchcancel", end);
    return () => {
      el.removeEventListener("touchstart", start);
      el.removeEventListener("touchmove", move);
      el.removeEventListener("touchend", end);
      el.removeEventListener("touchcancel", end);
    };
  }, [opts.ready]);

  return ref;
}

