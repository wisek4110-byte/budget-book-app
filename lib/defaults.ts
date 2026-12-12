// 저장소에 포함되는 기본 퀵버튼 (예시). 실제 개인 설정은 노션 설정 페이지나 앱의 설정 탭에서 관리하세요.
import type { Settings } from "./types";

export const DEFAULT_SETTINGS: Settings = {
  version: 1,
  groups: ["자주 쓰는 지출", "고정지출", "정기수입", "월급통장 쪼개기", "적금"],
  actions: [
    {
      id: "coffee", group: "자주 쓰는 지출", label: "☕ 커피", amount: null,
      entries: [{ title: "커피", types: ["지출"], categories: ["커피/음료"], account: "간편결제", method: "페이송금/결제" }],
    },
    {
      id: "lunch", group: "자주 쓰는 지출", label: "🍱 점심", amount: null,
      entries: [{ title: "(점심) ", types: ["지출"], categories: ["식비/간식"], account: "간편결제", method: "페이송금/결제" }],
    },
    {
      id: "bus", group: "자주 쓰는 지출", label: "🚌 교통", amount: null,
      entries: [{ title: "버스 교통대금 🚌", types: ["지출"], categories: ["교통/차량"], account: "생활비통장" }],
    },
    {
      id: "music", group: "고정지출", label: "🎵 음악 스트리밍", amount: 10900,
      entries: [{ title: "음악 스트리밍", types: ["지출"], categories: ["디지털구독"], account: "구독통장", fixed: true }],
    },
    {
      id: "rent", group: "고정지출", label: "🏠 {M}월 관리비", amount: null,
      entries: [{ title: "{M}월 관리비", types: ["지출"], categories: ["주거/공과금"], account: "월급통장", method: "자동이체", fixed: true }],
    },
    {
      id: "salary", group: "정기수입", label: "💰 월급", amount: null,
      entries: [{ title: "월급", types: ["수입"], categories: ["급여"], account: "월급통장" }],
    },
    {
      id: "split-life", group: "월급통장 쪼개기", label: "💸 생활비 이체", amount: 300000,
      entries: [
        { title: "월급통장쪼개기(생활비 이체)", types: ["이체(출금)"], categories: ["통장쪼개기"], account: "월급통장" },
        { title: "생활비 입금", types: ["이체(입금)"], categories: ["통장쪼개기"], account: "생활비통장" },
      ],
    },
    {
      id: "saving", group: "적금", label: "🐷 적금", amount: 200000,
      entries: [
        { title: "적금이체", types: ["이체(출금)"], categories: ["저축/적금"], account: "월급통장" },
        { title: "적금 🐷", types: ["적금", "이체(입금)"], categories: ["저축/적금"], account: "적금통장", savings: "자유적금" },
      ],
    },
  ],
};
