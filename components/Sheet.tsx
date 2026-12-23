"use client";
import { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import Icon from "./Icon";

// 휴대폰 '뒤로' 버튼으로 시트·설정 화면이 닫히도록 history에 한 단계 쌓음
// onClose가 false를 돌려주면(예: 저장 안 한 변경 확인에서 취소) 닫지 않고 기록을 다시 쌓음
export function useBackClose(open: boolean, onClose: () => void | boolean) {
  const cb = useRef(onClose);
  cb.current = onClose;
  useEffect(() => {
    if (!open) return;
    const depth = (window.history.state?.layer ?? 0) + 1;
    window.history.pushState({ ...(window.history.state || {}), layer: depth }, "");
    let poppedByUser = false;
    const onPop = (e: PopStateEvent) => {
      if ((e.state?.layer ?? 0) < depth) {
        if (cb.current() === false) {
          window.history.pushState({ ...(window.history.state || {}), layer: depth }, "");
          return;
        }
        poppedByUser = true;
      }
    };
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      if (!poppedByUser && window.history.state?.layer === depth) window.history.back();
    };
  }, [open]);
}

// 시트 위에 시트가 열릴 수 있으므로(예: 입력 → 고정지출 불러오기) 맨 위 시트만 Esc·Tab을 처리
const openSheets: string[] = [];

export default function Sheet({ title, onClose, children, className }: { title: React.ReactNode; onClose: () => void; children: React.ReactNode; className?: string }) {
  const titleId = useId();
  const sheetRef = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useBackClose(true, onClose);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    openSheets.push(titleId);
    const onKey = (e: KeyboardEvent) => {
      if (openSheets[openSheets.length - 1] !== titleId) return;
      if (e.key === "Escape") close.current();
      // 시트 안에서만 Tab 이동
      if (e.key === "Tab" && sheetRef.current) {
        const f = sheetRef.current.querySelectorAll<HTMLElement>('button:not([disabled]), input, select, textarea, a[href], [tabindex]:not([tabindex="-1"])');
        if (!f.length) return;
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    if (!sheetRef.current?.contains(document.activeElement)) sheetRef.current?.focus();
    return () => {
      window.removeEventListener("keydown", onKey);
      openSheets.splice(openSheets.indexOf(titleId), 1);
      if (!openSheets.length) document.body.style.overflow = "";
      opener?.focus?.({ preventScroll: true });
    };
  }, [titleId]);

  // body로 옮겨 그려서, 시트 안에서 연 시트도 화면 전체를 덮도록
  return createPortal(
    <div className="backdrop" onClick={onClose}>
      <div className={`sheet ${className || ""}`} ref={sheetRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={titleId} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-grip" aria-hidden />
        <div className="sheet-head">
          <h3 id={titleId}>{title}</h3>
          <button className="icon-btn" onClick={onClose} aria-label="닫기"><Icon name="x" /></button>
        </div>
        {children}
      </div>
    </div>,
    document.body
  );
}

export function AmountInput({ value, onChange, autoFocus, id, invalid, describedBy }: { value: number; onChange: (n: number) => void; autoFocus?: boolean; id?: string; invalid?: boolean; describedBy?: string }) {
  return (
    <>
      <div className="input-wrap">
        <input
          id={id}
          className="input big"
          inputMode="numeric"
          enterKeyHint="done"
          autoComplete="off"
          autoFocus={autoFocus}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          value={value ? value.toLocaleString("ko-KR") : ""}
          placeholder="0"
          onChange={(e) => onChange(Number(e.target.value.replace(/[^\d]/g, "")) || 0)}
        />
        <span className="suffix" aria-hidden>원</span>
      </div>
      <div className="amount-presets">
        {[1000, 5000, 10000, 50000].map((v) => (
          <button type="button" key={v} onClick={() => onChange(value + v)} aria-label={`${v.toLocaleString("ko-KR")}원 더하기`}>
            +{v >= 10000 ? `${v / 10000}만` : `${v / 1000}천`}
          </button>
        ))}
        <button type="button" onClick={() => onChange(0)} aria-label="금액 지우기">지움</button>
      </div>
    </>
  );
}

export function FieldError({ id, msg }: { id: string; msg?: string }) {
  if (!msg) return null;
  return (
    <div className="field-error" id={id} role="alert">
      <Icon name="alert" size={15} /> {msg}
    </div>
  );
}

export function Skeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div aria-busy="true" aria-label="불러오는 중">
      {Array.from({ length: rows }).map((_, i) => (
        <div className="skel-row" key={i}>
          <div className="skel a" />
          <div className="b"><i className="skel" style={{ width: `${60 - i * 8}%` }} /><i className="skel" style={{ width: "40%" }} /></div>
          <div className="skel c" />
        </div>
      ))}
    </div>
  );
}
