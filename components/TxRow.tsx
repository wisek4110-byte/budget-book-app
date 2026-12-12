"use client";
import { kindOf, nameOf, namesOf, num } from "@/lib/client";
import type { Tx } from "@/lib/types";
import { useApp } from "./AppContext";

const KIND_LABEL = { expense: "지출", income: "수입", transfer: "이체", other: "기타" } as const;

export default function TxRow({ tx }: { tx: Tx }) {
  const { meta, editTx } = useApp();
  const kind = kindOf(tx, meta);
  const sign = kind === "expense" ? "-" : kind === "income" ? "+" : tx.signed != null ? (tx.signed >= 0 ? "+" : "-") : "";
  const cats = namesOf(meta.categories, tx.categoryIds);
  const sub = [cats.join(", "), tx.accountIds.map((id) => nameOf(meta.accounts, id)).join(", "), tx.method].filter(Boolean).join(" · ");
  const initial = (cats[0] || KIND_LABEL[kind]).slice(0, 2);
  return (
    <button
      className="tx"
      onClick={() => editTx(tx)}
      aria-label={`${tx.title || "내역 없음"}, ${KIND_LABEL[kind]} ${num(tx.amount)}원, ${sub}${tx.fixed ? ", 고정지출" : ""}. 눌러서 수정`}
    >
      <span className={`tx-dot ${kind}`} aria-hidden>{initial}</span>
      <span className="main" aria-hidden>
        <span className="t" style={{ display: "block" }}>
          {tx.title || "(내역 없음)"}
          {tx.fixed && <span className="badge">고정</span>}
          {tx.excluded && <span className="badge">통계제외</span>}
        </span>
        <span className="s" style={{ display: "block" }}>{sub}{tx.memo ? ` · ${tx.memo}` : ""}</span>
      </span>
      <span className={`amt ${kind}`} aria-hidden>{sign}{num(tx.amount)}</span>
    </button>
  );
}
