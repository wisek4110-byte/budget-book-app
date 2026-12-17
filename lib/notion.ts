// 노션 API 데이터 계층 (서버 전용)
import { ACC, CAT, DEFAULT_METHODS, METHOD_CANDIDATES, SAV, TX, TYPE, env, isDemo } from "./config";
import * as mock from "./mock";
import type { Account, AccountInput, Category, Meta, Photo, Ref, SavingsProduct, Settings, Tx, TxInput } from "./types";

const API = "https://api.notion.com/v1";
const VERSION = "2022-06-28";

export const normId = (id: string) => id.replace(/-/g, "").toLowerCase();

async function notion<T = any>(path: string, method = "GET", body?: unknown, attempt = 0): Promise<T> {
  const res = await fetch(API + path, {
    method,
    headers: {
      Authorization: `Bearer ${env.token}`,
      "Notion-Version": VERSION,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  if ((res.status === 429 || res.status >= 500) && attempt < 3) {
    const wait = Number(res.headers.get("retry-after") || 1) * 1000;
    await new Promise((r) => setTimeout(r, wait * (attempt + 1)));
    return notion(path, method, body, attempt + 1);
  }
  if (!res.ok) {
    const text = await res.text();
    let msg = text;
    try {
      msg = JSON.parse(text).message || text;
    } catch {}
    throw new Error(`Notion ${res.status}: ${msg}`);
  }
  return res.json();
}

async function queryAll(dbId: string, body: Record<string, unknown> = {}): Promise<any[]> {
  const out: any[] = [];
  let cursor: string | undefined;
  do {
    const r = await notion(`/databases/${dbId}/query`, "POST", {
      ...body,
      page_size: 100,
      ...(cursor ? { start_cursor: cursor } : {}),
    });
    out.push(...r.results);
    cursor = r.has_more ? r.next_cursor : undefined;
  } while (cursor);
  return out;
}

// ───────── 속성 읽기 헬퍼 ─────────
const plain = (arr: any[] | undefined) => (arr || []).map((t) => t.plain_text).join("");
const title = (p: any) => plain(p?.title);
const text = (p: any) => plain(p?.rich_text);
const rel = (p: any): string[] => (p?.relation || []).map((r: any) => normId(r.id));
const num = (p: any): number | null => (typeof p?.number === "number" ? p.number : null);
const formula = (p: any): any => {
  const f = p?.formula;
  if (!f) return null;
  return f[f.type] ?? null;
};
const multi = (p: any): string[] => (p?.multi_select || []).map((o: any) => o.name);
const select = (p: any): string => p?.select?.name || "";
const date = (p: any): string | null => (p?.date?.start ? String(p.date.start).slice(0, 10) : null);
const numOrFormula = (p: any): number | null => {
  if (!p) return null;
  if (p.type === "number") return num(p);
  if (p.type === "formula") {
    const v = formula(p);
    return typeof v === "number" ? v : null;
  }
  if (p.type === "rollup") return typeof p.rollup?.number === "number" ? p.rollup.number : null;
  return null;
};

// ───────── 거래방법 속성 이름 확인 (노션에서 이름을 바꿔도 동작하도록) ─────────
let methodProp: string | null | undefined; // undefined = 아직 확인 전, null = 해당 속성 없음
let methodOptions: string[] = [];

function resolveMethod(txDb: any) {
  const props: Record<string, any> = txDb?.properties || {};
  const selects = Object.entries(props).filter(([, v]) => v?.type === "select").map(([k]) => k);
  const name = [TX.method, ...METHOD_CANDIDATES].find((n) => selects.includes(n)) ?? (selects.length === 1 ? selects[0] : null);
  methodProp = name;
  methodOptions = name ? (props[name].select?.options || []).map((o: any) => o.name) : [];
}

async function ensureSchema() {
  if (methodProp === undefined) resolveMethod(await notion(`/databases/${env.txDb}`));
}

function toTx(page: any): Tx {
  const p = page.properties;
  const signed = formula(p[TX.signed]);
  return {
    id: normId(page.id),
    title: title(p[TX.title]),
    date: (p[TX.date]?.date?.start || "").slice(0, 10),
    amount: num(p[TX.amount]) ?? 0,
    signed: typeof signed === "number" ? signed : null,
    typeIds: rel(p[TX.type]),
    categoryIds: rel(p[TX.category]),
    accountIds: rel(p[TX.account]),
    savingsIds: rel(p[TX.savings]),
    method: methodProp ? p[methodProp]?.select?.name ?? null : null,
    fixed: !!p[TX.fixed]?.checkbox,
    excluded: !!p[TX.excluded]?.checkbox,
    memo: text(p[TX.memo]),
    createdTime: page.created_time,
    url: page.url,
  };
}

function txProps(i: Partial<TxInput>) {
  const props: Record<string, unknown> = {};
  const relation = (ids: string[]) => ({ relation: ids.map((id) => ({ id })) });
  if (i.title !== undefined) props[TX.title] = { title: [{ text: { content: i.title } }] };
  if (i.date !== undefined) props[TX.date] = { date: { start: i.date } };
  if (i.amount !== undefined) props[TX.amount] = { number: i.amount };
  if (i.typeIds) props[TX.type] = relation(i.typeIds);
  if (i.categoryIds) props[TX.category] = relation(i.categoryIds);
  if (i.accountIds) props[TX.account] = relation(i.accountIds);
  if (i.savingsIds && env.savingsDb) props[TX.savings] = relation(i.savingsIds);
  if (i.method !== undefined && methodProp) props[methodProp] = { select: i.method ? { name: i.method } : null };
  if (i.fixed !== undefined) props[TX.fixed] = { checkbox: i.fixed };
  if (i.excluded !== undefined) props[TX.excluded] = { checkbox: i.excluded };
  if (i.memo !== undefined) props[TX.memo] = { rich_text: i.memo ? [{ text: { content: i.memo } }] : [] };
  return props;
}

// ───────── 캐시 ─────────
let metaCache: { at: number; data: Meta } | null = null;
let savingsDetail: SavingsProduct[] = []; // getMeta와 같이 갱신
let txCache: { at: number; data: Tx[] } | null = null;
const META_TTL = 5 * 60_000;
const TX_TTL = 60_000;

export function invalidate() {
  txCache = null;
}

export async function getMeta(force = false): Promise<Meta> {
  if (isDemo()) return mock.getMeta();
  if (!force && metaCache && Date.now() - metaCache.at < META_TTL) return metaCache.data;

  const [accPages, catPages, typePages, savPages, txDb, accDb] = await Promise.all([
    // 노션 API는 순서를 보장하지 않으므로 만든 순서로 정렬 (앱의 '계좌 순서'가 없을 때 기본값)
    queryAll(env.accountDb, { sorts: [{ timestamp: "created_time", direction: "ascending" }] }),
    queryAll(env.categoryDb),
    queryAll(env.typeDb),
    env.savingsDb ? queryAll(env.savingsDb) : Promise.resolve([]),
    notion(`/databases/${env.txDb}`),
    notion(`/databases/${env.accountDb}`).catch(() => null),
  ]);

  const accounts: Account[] = accPages.map((pg) => {
    const p = pg.properties;
    const briefing = formula(p[ACC.briefing]);
    return {
      id: normId(pg.id),
      name: title(p[ACC.title]),
      kinds: multi(p[ACC.kinds]),
      description: text(p[ACC.description]),
      budget: num(p[ACC.budget]),
      baseDay: num(p[ACC.baseDay]),
      briefing: typeof briefing === "string" ? briefing : "",
    };
  });
  const categories: Category[] = catPages
    .map((pg) => ({ id: normId(pg.id), name: title(pg.properties[CAT.title]), typeIds: rel(pg.properties[CAT.type]) }))
    .sort((a, b) => a.name.localeCompare(b.name, "ko"));
  const types: Ref[] = typePages.map((pg) => ({ id: normId(pg.id), name: title(pg.properties[TYPE.title]) }));
  const savings: Ref[] = savPages
    .filter((pg) => !pg.properties[SAV.matured]?.checkbox)
    .map((pg) => ({ id: normId(pg.id), name: title(pg.properties[SAV.title]) }));
  savingsDetail = savPages.map((pg) => {
    const p = pg.properties;
    return {
      id: normId(pg.id),
      name: title(p[SAV.title]),
      kind: select(p[SAV.kind]),
      bank: select(p[SAV.bank]),
      payment: numOrFormula(p[SAV.payment]),
      rate: numOrFormula(p[SAV.rate]),
      start: date(p[SAV.start]),
      end: date(p[SAV.end]),
      matured: !!p[SAV.matured]?.checkbox,
      months: numOrFormula(p[SAV.months]),
      target: numOrFormula(p[SAV.target]),
      maturityAmount: numOrFormula(p[SAV.maturityAmount]),
    };
  });
  resolveMethod(txDb);
  const kindOpts: string[] = (accDb?.properties?.[ACC.kinds]?.multi_select?.options || []).map((o: any) => o.name);

  const data: Meta = {
    accounts,
    accountKinds: kindOpts.length ? kindOpts : [...new Set(accounts.flatMap((a) => a.kinds))],
    categories,
    types,
    savings,
    methods: methodProp ? (methodOptions.length ? methodOptions : DEFAULT_METHODS) : [],
    demo: false,
    settingsInNotion: !!env.settingsPage,
  };
  metaCache = { at: Date.now(), data };
  return data;
}

export async function listTx(from?: string, to?: string): Promise<Tx[]> {
  if (isDemo()) return mock.listTx(from, to);
  await ensureSchema();
  const and: any[] = [];
  if (from) and.push({ property: TX.date, date: { on_or_after: from } });
  if (to) and.push({ property: TX.date, date: { on_or_before: to } });
  const pages = await queryAll(env.txDb, {
    ...(and.length ? { filter: { and } } : {}),
    sorts: [
      { property: TX.date, direction: "descending" },
      { timestamp: "created_time", direction: "descending" },
    ],
  });
  return pages.map(toTx);
}

export async function allTx(): Promise<Tx[]> {
  if (isDemo()) return mock.listTx();
  if (txCache && Date.now() - txCache.at < TX_TTL) return txCache.data;
  const data = await listTx();
  txCache = { at: Date.now(), data };
  return data;
}

export async function createTx(inputs: TxInput[]): Promise<Tx[]> {
  if (isDemo()) return mock.createTx(inputs);
  await ensureSchema();
  const out: Tx[] = [];
  for (const i of inputs) {
    const page = await notion("/pages", "POST", { parent: { database_id: env.txDb }, properties: txProps(i) });
    out.push(toTx(page));
  }
  invalidate();
  return out;
}

export async function updateTx(id: string, input: Partial<TxInput>): Promise<Tx> {
  if (isDemo()) return mock.updateTx(id, input);
  await ensureSchema();
  const page = await notion(`/pages/${id}`, "PATCH", { properties: txProps(input) });
  invalidate();
  return toTx(page);
}

export async function deleteTx(id: string): Promise<void> {
  if (isDemo()) return mock.deleteTx(id);
  await notion(`/pages/${id}`, "PATCH", { archived: true });
  invalidate();
}

// ───────── 예적금 상품 (모은 돈 계산용) ─────────
export async function getSavingsProducts(): Promise<SavingsProduct[]> {
  if (isDemo()) return mock.savingsProducts();
  await getMeta();
  return savingsDetail;
}

// ───────── 계좌 추가: 계좌관리DB에 새 페이지 ─────────
export async function createAccount(i: AccountInput): Promise<Account> {
  if (isDemo()) return mock.createAccount(i);
  const props: Record<string, unknown> = {
    [ACC.title]: { title: [{ text: { content: i.name } }] },
  };
  if (i.kinds.length) props[ACC.kinds] = { multi_select: i.kinds.map((name) => ({ name })) };
  if (i.description) props[ACC.description] = { rich_text: [{ text: { content: i.description } }] };
  if (i.budget != null) props[ACC.budget] = { number: i.budget };
  if (i.baseDay != null) props[ACC.baseDay] = { number: i.baseDay };
  const page = await notion("/pages", "POST", { parent: { database_id: env.accountDb }, properties: props });
  metaCache = null; // 다음 /api/meta 때 새 계좌가 보이도록
  return {
    id: normId(page.id),
    name: i.name,
    kinds: i.kinds,
    description: i.description || "",
    budget: i.budget ?? null,
    baseDay: i.baseDay ?? null,
    briefing: "",
  };
}

// ───────── 퀵버튼 설정: 노션 페이지의 코드 블록(JSON)에 저장 ─────────
async function findSettingsBlock(): Promise<{ id: string; json: string } | null> {
  let cursor: string | undefined;
  do {
    const r = await notion(`/blocks/${env.settingsPage}/children?page_size=100${cursor ? `&start_cursor=${cursor}` : ""}`);
    for (const b of r.results) {
      if (b.type === "code") return { id: b.id, json: plain(b.code.rich_text) };
    }
    cursor = r.has_more ? r.next_cursor : undefined;
  } while (cursor);
  return null;
}

export async function getSettings(): Promise<Settings | null> {
  if (!env.settingsPage || isDemo()) return null;
  const block = await findSettingsBlock();
  if (!block || !block.json.trim()) return null;
  return JSON.parse(block.json);
}

export async function saveSettings(s: Settings): Promise<void> {
  if (!env.settingsPage || isDemo()) throw new Error("NOTION_SETTINGS_PAGE_ID가 설정되지 않았습니다.");
  const json = JSON.stringify(s, null, 1);
  const chunks: { type: "text"; text: { content: string } }[] = [];
  for (let i = 0; i < json.length; i += 1900) chunks.push({ type: "text", text: { content: json.slice(i, i + 1900) } });
  if (chunks.length > 100) throw new Error("설정이 너무 큽니다.");
  const code = { rich_text: chunks, language: "json" };
  const block = await findSettingsBlock();
  if (block) await notion(`/blocks/${block.id}`, "PATCH", { code });
  else await notion(`/blocks/${env.settingsPage}/children`, "PATCH", { children: [{ object: "block", type: "code", code }] });
}

// ───────── 사진: 노션 파일 업로드 → 거래 페이지 본문에 이미지 블록으로 추가 ─────────
export async function addPhoto(pageId: string, file: Blob, filename: string): Promise<Photo> {
  if (isDemo()) return mock.addPhoto(pageId, file, filename);
  const type = file.type || "image/jpeg";
  const fu = await notion<{ id: string }>("/file_uploads", "POST", { filename, content_type: type });
  const form = new FormData();
  form.append("file", file, filename);
  const res = await fetch(`${API}/file_uploads/${fu.id}/send`, {
    method: "POST",
    headers: { Authorization: `Bearer ${env.token}`, "Notion-Version": VERSION },
    body: form,
    cache: "no-store",
  });
  if (!res.ok) {
    const t = await res.text();
    let msg = t;
    try {
      msg = JSON.parse(t).message || t;
    } catch {}
    throw new Error(`Notion ${res.status}: ${msg}`);
  }
  const r = await notion<{ results: any[] }>(`/blocks/${pageId}/children`, "PATCH", {
    children: [{ object: "block", type: "image", image: { type: "file_upload", file_upload: { id: fu.id } } }],
  });
  const block = r.results?.[r.results.length - 1];
  return { id: normId(block?.id || fu.id), url: block?.image?.file?.url || "", name: filename };
}

export async function listPhotos(pageId: string): Promise<Photo[]> {
  if (isDemo()) return mock.listPhotos(pageId);
  const out: Photo[] = [];
  let cursor: string | undefined;
  do {
    const r = await notion<any>(`/blocks/${pageId}/children?page_size=100${cursor ? `&start_cursor=${cursor}` : ""}`);
    for (const b of r.results) {
      if (b.type !== "image") continue;
      const url = b.image?.file?.url || b.image?.external?.url || "";
      const name = b.image?.name || undefined;
      if (url) out.push({ id: normId(b.id), url, name });
    }
    cursor = r.has_more ? r.next_cursor : undefined;
  } while (cursor);
  return out;
}

export async function deletePhoto(blockId: string) {
  if (isDemo()) return mock.deletePhoto(blockId);
  await notion(`/blocks/${blockId}`, "DELETE");
}
