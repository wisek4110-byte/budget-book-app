// 계좌 순서·적금 계좌 판별 (서버·클라이언트 공용)
import type { Account } from "./types";

// 계좌유형에 '적금'이나 '예금'이 들어 있으면 적금 계좌로 봄 (예: 🏦 적금)
export const isSavingsAccount = (kinds: string[]) => kinds.some((k) => k.includes("적금") || k.includes("예금"));

// 저장된 순서(ID 목록)대로 정렬. 목록에 없는 계좌(새로 생긴 계좌 등)는 원래 순서대로 맨 뒤에
export function orderAccounts<T extends Pick<Account, "id">>(list: T[], order?: string[]): T[] {
  if (!order?.length) return list;
  const rank = new Map(order.map((id, i) => [id, i]));
  return list
    .map((a, i) => ({ a, r: rank.get(a.id) ?? order.length + i }))
    .sort((x, y) => x.r - y.r)
    .map((x) => x.a);
}

// 두 날짜 사이 개월 수 (가입일~만기일)
export function monthsBetween(a: string, b: string) {
  const [y1, m1, d1] = a.split("-").map(Number);
  const [y2, m2, d2] = b.split("-").map(Number);
  return Math.max(0, (y2 - y1) * 12 + (m2 - m1) - (d2 < d1 ? 1 : 0));
}
