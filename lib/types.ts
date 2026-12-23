// 공용 타입 (서버·클라이언트 공용)

export type Ref = { id: string; name: string };

export type Category = Ref & { typeIds: string[] };

export type Account = Ref & {
  kinds: string[]; // 계좌유형
  description: string;
  budget: number | null; // 월 할당예산
  baseDay: number | null; // 예산 기준일
  briefing: string; // 월별 예산브리핑 (노션 수식 결과)
};

export type Meta = {
  accounts: Account[]; // 기본: 노션에 만든 순서. 앱에서는 설정의 accountOrder 순서로 다시 정렬해서 씀
  accountKinds: string[]; // 계좌유형 선택지 (계좌 추가할 때)
  categories: Category[];
  types: Ref[]; // 구분 (수입/지출/이체(입금)/이체(출금)/적금/예금)
  savings: Ref[]; // 예적금관리
  methods: string[]; // 거래방법 옵션
  demo: boolean;
  settingsInNotion: boolean;
};

export type Tx = {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  amount: number;
  signed: number | null; // 노션 '계산용 금액' 수식값 (+입금 / -출금)
  typeIds: string[];
  categoryIds: string[];
  accountIds: string[];
  savingsIds: string[];
  method: string | null;
  fixed: boolean;
  excluded: boolean;
  memo: string;
  createdTime: string;
  url?: string;
};

// 노션에 쓸 때 쓰는 입력값 (ID 기준)
export type TxInput = {
  title: string;
  date: string;
  amount: number;
  typeIds: string[];
  categoryIds: string[];
  accountIds: string[];
  savingsIds?: string[];
  method?: string | null;
  fixed?: boolean;
  excluded?: boolean;
  memo?: string;
};

// ───────── 퀵버튼 설정 (이름 기준 — 노션에서 이름이 바뀌지 않는 한 유지) ─────────

export type ActionEntry = {
  title: string; // 내역. {M} = 월(숫자), {YYYY} = 연도
  types: string[]; // 구분 이름들
  categories: string[]; // 카테고리 이름들
  account: string; // 계좌 이름
  method?: string | null;
  fixed?: boolean;
  excluded?: boolean;
  savings?: string | null; // 예적금 상품명
  memo?: string;
  amount?: number | null; // 비우면 버튼 금액 사용 (나눠서 입금할 때만 지정)
};

export type QuickAction = {
  id: string;
  group: string;
  label: string;
  amount: number | null; // null = 누를 때 금액 입력
  instant?: boolean; // 확인창 없이 바로 기록
  entries: ActionEntry[];
};

export type Settings = {
  version: 1;
  groups: string[]; // 그룹 표시 순서
  actions: QuickAction[];
  defaultAccount?: string; // (예전 설정, 지금은 쓰지 않음 — 입력 폼은 항상 빈 칸에서 시작)
  defaultMethod?: string; // (예전 설정, 지금은 쓰지 않음)
  accountOrder?: string[]; // 계좌 표시 순서 (계좌 ID). 없는 계좌는 노션에 만든 순서대로 뒤에 붙음
};

// 계좌 추가 입력값
export type AccountInput = {
  name: string;
  kinds: string[];
  description?: string;
  budget?: number | null;
  baseDay?: number | null;
};

export type Balance = {
  id: string;
  name: string;
  kinds: string[];
  description: string;
  balance: number;
  budget: number | null;
  baseDay: number | null;
  periodStart: string | null;
  periodEnd: string | null;
  periodSpent: number;
  briefing: string;
  savings: boolean; // 계좌유형에 적금·예금이 들어간 계좌
};

// 예적금관리DB 상품 (노션 값 그대로)
export type SavingsProduct = {
  id: string;
  name: string;
  kind: string; // 상품 유형: 적금 / 예금
  bank: string;
  payment: number | null; // 납입/원금 (적금 = 월 납입액, 예금 = 원금)
  rate: number | null; // 연 이자율 (0.05 = 5%)
  start: string | null; // 가입일
  end: string | null; // 만기일
  matured: boolean; // 만기 체크
  months: number | null; // 개월수
  target: number | null; // 예상 총 원금
  maturityAmount: number | null; // 최종 만기 수령액
};

// 상품별로 모은 돈 = 연결된 거래(예적금관리) 금액 합계. 출금 거래는 뺌
export type SavingsSummary = SavingsProduct & {
  saved: number;
  count: number; // 넣은 횟수
  paidThisMonth: boolean;
  lastDate: string | null;
};

export type BalancesResponse = { accounts: Balance[]; savings: SavingsSummary[] };

// 거래 페이지 본문에 붙은 사진
export type Photo = { id: string; url: string; name?: string };
