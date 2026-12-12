"use client";
import { kindOf, nameOf, namesOf, num } from "@/lib/client";
import type { Tx } from "@/lib/types";
import { useApp } from "./AppContext";

export default function TxRow({ tx }: { tx: Tx }) {
  const { meta, editTx } = useApp();
  const kind = kindOf(tx, meta);
  const sign = kind === "expense" ? "-" : kind === "income" ? "+" : tx.signed != null ? (tx.signed >= 0 ? "+" : "-") : "";
  const sub = [
    namesOf(meta.categories, tx.categoryIds).join(", "),
    tx.accountIds.map((id) => nameOf(meta.accounts, id)).join(", "),
    tx.method,
  ].filter(Boolean).join(" · ");
  return (
    <button className="tx" onClick={() => editTx(tx)}>
      <div className="main">
        <div className="t">
          {tx.title || "(내역 없음)"}
          {tx.fixed && <span className="badge">고정</span>}
          {tx.excluded && <span className="badge">통계제외</span>}
        </div>
        <div className="s">{sub}{tx.memo ? ` · ${tx.memo}` : ""}</div>
      </div>
      <div className={`amt ${kind}`}>{sign}{num(tx.amount)}</div>
    </button>
  );
}
