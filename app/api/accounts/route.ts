import { handle } from "@/lib/auth";
import { createAccount, getMeta } from "@/lib/notion";
import type { AccountInput } from "@/lib/types";

export const dynamic = "force-dynamic";

// 계좌 추가 → 노션 계좌관리DB에 새 페이지
export async function POST(req: Request) {
  return handle(req, async () => {
    const body = (await req.json().catch(() => ({}))) as { account?: Partial<AccountInput> };
    const a = body.account || {};
    const name = String(a.name || "").trim();
    if (!name) throw new Error("계좌 이름을 입력하세요.");
    if (name.length > 100) throw new Error("계좌 이름이 너무 길어요 (100자 이하).");
    const meta = await getMeta();
    const kinds = Array.isArray(a.kinds) ? a.kinds.map(String).filter((k) => meta.accountKinds.includes(k)) : [];
    const budget = a.budget == null || a.budget === 0 ? null : Number(a.budget);
    if (budget != null && (!Number.isFinite(budget) || budget < 0)) throw new Error("월 할당예산이 올바르지 않아요.");
    const baseDay = a.baseDay == null ? null : Number(a.baseDay);
    if (baseDay != null && !(Number.isInteger(baseDay) && baseDay >= 1 && baseDay <= 31)) throw new Error("예산 기준일은 1~31 사이 숫자예요.");
    const description = String(a.description || "").trim().slice(0, 2000);
    return createAccount({ name, kinds, description, budget, baseDay });
  });
}
