"use client";
import { useEffect, useMemo, useState } from "react";
import { addMonths, api, monthRange, num } from "@/lib/client";
import type { Tx } from "@/lib/types";
import { buildSpending, toSpendRows } from "@/lib/spending";
import { useApp } from "./AppContext";
import { MonthNav } from "./History";
import { Skeleton } from "./Sheet";
import { MonthDeltas, SpendBars, SpendPie } from "./SpendCharts";

export default function Charts() {
  const { meta, version, toast } = useApp();
  const now = new Date();
  const [ym, setYm] = useState({
    year: now.getFullYear(),
    month0: now.getMonth(),
  });
  const [txs, setTxs] = useState<Tx[] | null>(null);
  const [withFixed, setWithFixed] = useState(true);
  const [showTable, setShowTable] = useState(false);

  const months = useMemo(
    () => [-2, -1, 0].map((d) => addMonths(ym.year, ym.month0, d)),
    [ym],
  );

  useEffect(() => {
    setTxs(null);
    const from = monthRange(months[0].year, months[0].month0).from;
    const to = monthRange(months[2].year, months[2].month0).to;
    api<Tx[]>(`/api/transactions?from=${from}&to=${to}`)
      .then(setTxs)
      .catch((e) => toast(e.message, true));
  }, [months, version, toast]);

  const model = useMemo(
    () =>
      txs ? buildSpending(toSpendRows(txs, meta), months, withFixed) : null,
    [txs, meta, months, withFixed],
  );

  const move = (d: number) => setYm(addMonths(ym.year, ym.month0, d));

  return (
    <div className="page">
      <MonthNav
        ym={ym}
        isNow={ym.year === now.getFullYear() && ym.month0 === now.getMonth()}
        onMove={move}
        onToday={() =>
          setYm({ year: now.getFullYear(), month0: now.getMonth() })
        }
      />
      <div
        className="seg"
        role="group"
        aria-label="지출 범위"
        style={{ marginBottom: 0 }}
      >
        <button aria-pressed={withFixed} onClick={() => setWithFixed(true)}>
          고정지출 포함
        </button>
        <button aria-pressed={!withFixed} onClick={() => setWithFixed(false)}>
          변동지출만
        </button>
      </div>

      {!model ? (
        <div className="card">
          <Skeleton rows={5} />
        </div>
      ) : (
        <>
          <div className="card">
            <h2>
              {ym.month0 + 1}월 카테고리별 지출{" "}
              <small>통계 제외 항목 빼고</small>
            </h2>
            <SpendPie model={model} month0={ym.month0} />
          </div>

          <div className="card">
            <h2>
              최근 3개월 지출 추이{" "}
              <button
                className="btn small"
                aria-pressed={showTable}
                onClick={() => setShowTable(!showTable)}
              >
                {showTable ? "차트로 보기" : "표로 보기"}
              </button>
            </h2>
            {showTable ? (
              <table className="data">
                <caption className="sr-only">
                  최근 3개월 카테고리별 지출(원)
                </caption>
                <thead>
                  <tr>
                    <th scope="col">카테고리</th>
                    {model.byMonth.map((m) => (
                      <th scope="col" key={m.key as string}>
                        {m.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {model.series.map((s) => (
                    <tr key={s}>
                      <th scope="row">{s}</th>
                      {model.byMonth.map((m) => (
                        <td key={m.key as string}>{num(m[s] as number)}</td>
                      ))}
                    </tr>
                  ))}
                  <tr>
                    <th scope="row">
                      <b>합계</b>
                    </th>
                    {model.byMonth.map((m) => (
                      <td key={m.key as string}>
                        <b>{num(m.total as number)}</b>
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            ) : (
              <>
                <SpendBars model={model} />
                <MonthDeltas model={model} />
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
}
