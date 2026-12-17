// 서버 전용 설정. 노션 속성 이름이 바뀌면 여기만 고치면 됩니다.

export const env = {
  token: process.env.NOTION_TOKEN || "",
  password: process.env.APP_PASSWORD || "",
  txDb: process.env.NOTION_TX_DB_ID || "",
  accountDb: process.env.NOTION_ACCOUNT_DB_ID || "",
  categoryDb: process.env.NOTION_CATEGORY_DB_ID || "",
  typeDb: process.env.NOTION_TYPE_DB_ID || "",
  savingsDb: process.env.NOTION_SAVINGS_DB_ID || "",
  settingsPage: process.env.NOTION_SETTINGS_PAGE_ID || "",
  embedKey: process.env.EMBED_KEY || "", // 노션 임베드 위젯용 읽기 전용 키
};

export const isDemo = () => !env.token;

// 거래기록관리DB 속성
export const TX = {
  title: "내역",
  date: "날짜",
  amount: "거래금액",
  type: "구분",
  category: "카테고리",
  account: "거래계좌",
  method: "거래방법", // 없으면 아래 후보나 DB의 다른 선택(select) 속성을 자동으로 찾음
  fixed: "고정지출",
  excluded: "통계 제외",
  memo: "메모",
  savings: "예적금관리",
  signed: "계산용 금액",
} as const;

// 계좌관리DB 속성
export const ACC = {
  title: "이름",
  kinds: "계좌유형",
  description: "계좌 설명",
  budget: "월 할당예산",
  baseDay: "예산 기준일",
  briefing: "월별 예산브리핑",
} as const;

// 카테고리 관리DB
export const CAT = { title: "이름", type: "구분" } as const;
// 자산관리(구분) DB
export const TYPE = { title: "이름" } as const;
// 예적금관리DB
export const SAV = {
  title: "상품명",
  matured: "만기",
  kind: "상품 유형",
  bank: "은행",
  payment: "납입/원금",
  rate: "연 이자율",
  start: "가입일",
  end: "만기일",
  months: "개월수",
  target: "예상 총 원금",
  maturityAmount: "최종 만기 수령액",
} as const;

export const METHOD_CANDIDATES = ["거래방법", "결제방법", "결제수단", "거래수단"];

export const DEFAULT_METHODS = ["카드", "페이송금/결제", "계좌이체", "현금", "자동이체", "굿딜"];
