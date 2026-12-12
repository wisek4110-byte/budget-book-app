"use client";
import { useEffect } from "react";

export default function Sheet({ title, onClose, children }: { title: React.ReactNode; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [onClose]);
  return (
    <div className="backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-grip" />
        <h3>
          <span>{title}</span>
          <button className="icon-btn" onClick={onClose} aria-label="닫기">✕</button>
        </h3>
        {children}
      </div>
    </div>
  );
}

export function AmountInput({ value, onChange, autoFocus }: { value: number; onChange: (n: number) => void; autoFocus?: boolean }) {
  return (
    <>
      <input
        className="input big"
        inputMode="numeric"
        autoFocus={autoFocus}
        value={value ? value.toLocaleString("ko-KR") : ""}
        placeholder="0"
        onChange={(e) => onChange(Number(e.target.value.replace(/[^\d]/g, "")) || 0)}
      />
      <div className="amount-presets">
        {[1000, 5000, 10000, 50000].map((v) => (
          <button type="button" key={v} onClick={() => onChange(value + v)}>
            +{v >= 10000 ? `${v / 10000}만` : `${v / 1000}천`}
          </button>
        ))}
        <button type="button" onClick={() => onChange(0)}>지움</button>
      </div>
    </>
  );
}
