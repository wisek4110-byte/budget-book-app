// 데모(목업) 모드: NOTION_TOKEN이 없을 때 메모리에 가짜 데이터를 만들어 UI를 확인할 수 있게 합니다.
// 실제 사용자 데이터가 아닌 임의 생성 데이터입니다.
import { DEFAULT_METHODS } from "./config";
import type { Account, AccountInput, Category, Meta, Photo, Ref, SavingsProduct, Tx, TxInput } from "./types";

const types: Ref[] = ["수입", "지출", "이체(입금)", "이체(출금)", "적금", "예금"].map((name, i) => ({ id: `t${i}`, name }));
const T = Object.fromEntries(types.map((t) => [t.name, t.id]));

const catDefs: [string, string][] = [
  ["급여", "수입"], ["기타 수입", "수입"], ["금융소득", "수입"],
  ["식비/간식", "지출"], ["커피/음료", "지출"], ["교통/차량", "지출"], ["생필품/생활", "지출"],
  ["문화/취미", "지출"], ["의류/미용/뷰티", "지출"], ["의료/건강", "지출"], ["주거/공과금", "지출"],
  ["디지털구독", "지출"], ["보험", "지출"], ["기부/헌금", "지출"], ["경조사비/선물", "지출"],
  ["기타지출", "지출"], ["통장쪼개기", ""], ["저축/적금", "적금"], ["비상금 예치", "이체(입금)"],
];
const categories: Category[] = catDefs.map(([name, t], i) => ({ id: `c${i}`, name, typeIds: t ? [T[t]] : [] }));
const C = Object.fromEntries(categories.map((c) => [c.name, c.id]));

const accounts: Account[] = [
  { id: "a0", name: "월급통장", kinds: ["💰월급통장"], description: "급여·공과금", budget: 1000000, baseDay: 25, briefing: "" },
  { id: "a1", name: "생활비통장", kinds: ["💸생활비"], description: "변동 지출", budget: 300000, baseDay: 25, briefing: "" },
  { id: "a2", name: "간편결제", kinds: ["🍽️ 식사/카페"], description: "점심·커피", budget: 250000, baseDay: 25, briefing: "" },
  { id: "a3", name: "구독통장", kinds: ["💳구독"], description: "구독 서비스", budget: 60000, baseDay: null, briefing: "" },
  { id: "a4", name: "비상금통장", kinds: ["🐖비상금"], description: "", budget: null, baseDay: null, briefing: "" },
  { id: "a5", name: "적금통장", kinds: ["🏦 적금"], description: "", budget: null, baseDay: null, briefing: "" },
  { id: "a6", name: "현금", kinds: ["💵 현금"], description: "", budget: null, baseDay: null, briefing: "" },
];
const A = Object.fromEntries(accounts.map((a) => [a.name, a.id]));
const savings: Ref[] = [{ id: "s0", name: "자유적금" }, { id: "s1", name: "목돈예금" }];
const shift = (months: number, day = 25) => {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth() + months, day).toLocaleDateString("sv-SE");
};
// 데모용 예적금 상품 (임의 값)
const savingsInfo: SavingsProduct[] = [
  { id: "s0", name: "자유적금", kind: "적금", bank: "예시은행", payment: 200000, rate: 0.035, start: shift(-3), end: shift(9), matured: false, months: 12, target: 2400000, maturityAmount: 2447000 },
  { id: "s1", name: "목돈예금", kind: "예금", bank: "예시은행", payment: 1000000, rate: 0.03, start: shift(-2, 3), end: shift(10, 3), matured: false, months: 12, target: 1000000, maturityAmount: 1025380 },
  { id: "s2", name: "지난 적금", kind: "적금", bank: "예시은행", payment: 100000, rate: 0.02, start: shift(-15, 10), end: shift(-3, 10), matured: true, months: 12, target: 1200000, maturityAmount: 1213000 },
];

// 노션 '계산용 금액' 수식과 같은 규칙
function signedOf(t: Omit<Tx, "signed">): number {
  const tn = t.typeIds.map((id) => types.find((x) => x.id === id)?.name || "").join(",");
  const an = t.accountIds.map((id) => accounts.find((x) => x.id === id)?.name || "").join(",");
  if (tn.includes("수입") || tn.includes("이체(입금)")) return t.amount;
  if (tn.includes("지출") || tn.includes("이체(출금)")) return -t.amount;
  if (tn.includes("적금") || tn.includes("예금") || tn.includes("비상금"))
    return an.includes("적금") || an.includes("예금") || an.includes("페이") ? t.amount : -t.amount;
  return -t.amount;
}

let seed = 42;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const pick = <X,>(xs: X[]) => xs[Math.floor(rnd() * xs.length)];
const ymd = (d: Date) => d.toLocaleDateString("sv-SE");

let store: Tx[] = [];
let nextId = 1;

function add(i: TxInput, created?: string): Tx {
  const base: Omit<Tx, "signed"> = {
    id: `m${nextId++}`,
    title: i.title,
    date: i.date,
    amount: i.amount,
    typeIds: i.typeIds,
    categoryIds: i.categoryIds,
    accountIds: i.accountIds,
    savingsIds: i.savingsIds || [],
    method: i.method ?? null,
    fixed: !!i.fixed,
    excluded: !!i.excluded,
    memo: i.memo || "",
    createdTime: created || new Date().toISOString(),
  };
  const tx = { ...base, signed: signedOf(base) };
  store.push(tx);
  return tx;
}

function seedData() {
  if (store.length) return;
  const today = new Date();
  const start = new Date(today.getFullYear(), today.getMonth() - 3, 1);
  add({ title: "목돈예금 가입", date: shift(-2, 3), amount: 1000000, typeIds: [T["예금"], T["이체(입금)"]], categoryIds: [C["저축/적금"]], accountIds: [A["적금통장"]], savingsIds: ["s1"] });
  const daily: [string, string, string, number, number, string][] = [
    ["(점심) 김치찌개", "식비/간식", "간편결제", 7000, 12000, "페이송금/결제"],
    ["아메리카노", "커피/음료", "간편결제", 1500, 5500, "카드"],
    ["버스 교통대금", "교통/차량", "생활비통장", 1500, 3000, "카드"],
    ["편의점 간식", "식비/간식", "간편결제", 2000, 6000, "카드"],
    ["다이소 물품", "생필품/생활", "생활비통장", 3000, 15000, "카드"],
    ["(저녁) 떡볶이", "식비/간식", "간편결제", 8000, 15000, "페이송금/결제"],
    ["영화 관람", "문화/취미", "월급통장", 12000, 15000, "카드"],
    ["약국", "의료/건강", "월급통장", 3000, 20000, "카드"],
  ];
  for (let d = new Date(start); d <= today; d.setDate(d.getDate() + 1)) {
    const date = ymd(d);
    const n = Math.floor(rnd() * 3);
    for (let k = 0; k < n; k++) {
      const [title, cat, acc, lo, hi, method] = pick(daily);
      add({ title, date, amount: Math.round((lo + rnd() * (hi - lo)) / 100) * 100, typeIds: [T["지출"]], categoryIds: [C[cat]], accountIds: [A[acc]], method }, d.toISOString());
    }
    if (d.getDate() === 25) {
      add({ title: "월급", date, amount: 2500000, typeIds: [T["수입"]], categoryIds: [C["급여"]], accountIds: [A["월급통장"]] });
      const split: [string, number][] = [["생활비통장", 300000], ["간편결제", 250000], ["구독통장", 60000]];
      for (const [to, amt] of split) {
        add({ title: `월급통장쪼개기(${to})`, date, amount: amt, typeIds: [T["이체(출금)"]], categoryIds: [C["통장쪼개기"]], accountIds: [A["월급통장"]] });
        add({ title: `${to} 입금`, date, amount: amt, typeIds: [T["이체(입금)"]], categoryIds: [C["통장쪼개기"]], accountIds: [A[to]] });
      }
      add({ title: "적금이체", date, amount: 200000, typeIds: [T["이체(출금)"]], categoryIds: [C["저축/적금"]], accountIds: [A["월급통장"]] });
      add({ title: "적금 🐷", date, amount: 200000, typeIds: [T["적금"], T["이체(입금)"]], categoryIds: [C["저축/적금"]], accountIds: [A["적금통장"]], savingsIds: ["s0"] });
    }
    if (d.getDate() === 15) {
      add({ title: "음악 스트리밍", date, amount: 10900, typeIds: [T["지출"]], categoryIds: [C["디지털구독"]], accountIds: [A["구독통장"]], fixed: true });
      add({ title: "실손보험", date, amount: 18000, typeIds: [T["지출"]], categoryIds: [C["보험"]], accountIds: [A["생활비통장"]], fixed: true, method: "자동이체" });
      add({ title: `${d.getMonth() + 1}월 관리비`, date, amount: 60000 + Math.round(rnd() * 20000), typeIds: [T["지출"]], categoryIds: [C["주거/공과금"]], accountIds: [A["월급통장"]], fixed: true, method: "자동이체" });
    }
    if (d.getDate() === 9 && rnd() > 0.3) {
      add({ title: "옷", date, amount: 30000 + Math.round(rnd() * 50000), typeIds: [T["지출"]], categoryIds: [C["의류/미용/뷰티"]], accountIds: [A["월급통장"]], method: "카드" });
    }
  }
}

export function getMeta(): Meta {
  seedData();
  const accountKinds = [...new Set(accounts.flatMap((a) => a.kinds)), "🇰🇷 국가지원금"];
  return { accounts, accountKinds, categories, types, savings, methods: DEFAULT_METHODS, demo: true, settingsInNotion: false };
}

export function savingsProducts(): SavingsProduct[] {
  return savingsInfo;
}

let accSeq = 100;
export function createAccount(i: AccountInput): Account {
  const a: Account = { id: `a${accSeq++}`, name: i.name, kinds: i.kinds, description: i.description || "", budget: i.budget ?? null, baseDay: i.baseDay ?? null, briefing: "" };
  accounts.push(a);
  return a;
}

export function listTx(from?: string, to?: string): Tx[] {
  seedData();
  return store
    .filter((t) => (!from || t.date >= from) && (!to || t.date <= to))
    .sort((a, b) => (a.date === b.date ? b.createdTime.localeCompare(a.createdTime) : b.date.localeCompare(a.date)));
}

export function createTx(inputs: TxInput[]): Tx[] {
  seedData();
  return inputs.map((i) => add(i));
}

export function updateTx(id: string, input: Partial<TxInput>): Tx {
  const i = store.findIndex((t) => t.id === id);
  if (i < 0) throw new Error("not found");
  const t = { ...store[i], ...input } as Tx;
  t.signed = signedOf(t);
  store[i] = t;
  return t;
}

export function deleteTx(id: string) {
  store = store.filter((t) => t.id !== id);
}

// 데모 모드 사진 (메모리에만 보관)
const photos = new Map<string, Photo[]>();
let photoSeq = 1;
export async function addPhoto(pageId: string, file: Blob, filename: string): Promise<Photo> {
  const b64 = Buffer.from(await file.arrayBuffer()).toString("base64");
  const p = { id: `ph${photoSeq++}`, url: `data:${file.type || "image/jpeg"};base64,${b64}`, name: filename };
  photos.set(pageId, [...(photos.get(pageId) || []), p]);
  return p;
}
export function listPhotos(pageId: string): Photo[] {
  return photos.get(pageId) || [];
}
export function deletePhoto(blockId: string) {
  for (const [k, list] of photos) photos.set(k, list.filter((p) => p.id !== blockId));
}
