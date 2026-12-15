import { timingSafeEqual } from "crypto";
import { NextResponse } from "next/server";
import { env, isDemo } from "@/lib/config";
import { getMeta, listTx } from "@/lib/notion";
import { last3, rangeOf, toSpendRows, type SpendRow, type YM } from "@/lib/spending";

export const dynamic = "force-dynamic";

// 노션 임베드 위젯용: 지출 합계 계산에 필요한 값(날짜·금액·카테고리·고정지출 여부)만 돌려줌.
// 내역·메모·계좌는 보내지 않음. 키는 앱 비밀번호와 별개인 EMBED_KEY.
function keyOk(given: string) {
  if (isDemo()) return true;
  if (!env.embedKey) return false;
  const a = Buffer.from(given), b = Buffer.from(env.embedKey);
  return a.length === b.length && timingSafeEqual(a, b);
}

const cache = new Map<string, { at: number; rows: SpendRow[] }>();
const TTL = 60_000;

function seoulNow(): YM {
  const d = new Date(Date.now() + 9 * 3600_000);
  return { year: d.getUTCFullYear(), month0: d.getUTCMonth() };
}

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  if (!isDemo() && !env.embedKey) {
    return NextResponse.json({ error: "Vercel 환경변수에 EMBED_KEY를 설정해 주세요." }, { status: 403 });
  }
  if (!keyOk(q.get("key") || "")) return NextResponse.json({ error: "위젯 주소의 key가 맞지 않아요." }, { status: 401 });

  const m = /^(\d{4})-(\d{2})$/.exec(q.get("ym") || "");
  const ym: YM = m ? { year: +m[1], month0: +m[2] - 1 } : seoulNow();
  const months = last3(ym);
  const { from, to } = rangeOf(months);
  try {
    const hit = cache.get(from);
    let rows: SpendRow[];
    if (hit && Date.now() - hit.at < TTL && q.get("fresh") !== "1") rows = hit.rows;
    else {
      const [meta, txs] = await Promise.all([getMeta(), listTx(from, to)]);
      rows = toSpendRows(txs, meta);
      cache.set(from, { at: Date.now(), rows });
    }
    return NextResponse.json(
      { months, rows, demo: isDemo(), updatedAt: new Date().toISOString() },
      { headers: { "Cache-Control": "private, max-age=60" } }
    );
  } catch (e: any) {
    console.error(e);
    return NextResponse.json({ error: e?.message || String(e) }, { status: 500 });
  }
}
