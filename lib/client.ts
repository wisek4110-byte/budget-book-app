"use client";
// 클라이언트 공용 유틸
import type { Meta, Ref, Tx } from "./types";

const KEY = "bb-app-key";
export const getKey = () => (typeof window === "undefined" ? "" : localStorage.getItem(KEY) || "");
export const setKey = (k: string) => localStorage.setItem(KEY, k);

export class AuthError extends Error {}

export async function api<T = any>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { "Content-Type": "application/json", "x-app-key": getKey(), ...(init.headers || {}) },
  });
  if (res.status === 401) throw new AuthError("비밀번호가 필요합니다.");
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `요청 실패 (${res.status})`);
  return data as T;
}

// 사진 1장 업로드 → 거래 페이지 본문에 추가
export async function uploadPhoto(txId: string, blob: Blob, filename: string) {
  const form = new FormData();
  form.append("file", blob, filename);
  const res = await fetch(`/api/transactions/${txId}/photos`, { method: "POST", headers: { "x-app-key": getKey() }, body: form });
  if (res.status === 401) throw new AuthError("비밀번호가 필요합니다.");
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `사진 업로드 실패 (${res.status})`);
  return data;
}

// 노션에 보일 사진 파일 이름: 내역(MMDD)_번호.jpg
export function photoName(title: string, date: string, n: number) {
  const clean = (title || "사진").replace(/[\\/:*?"<>|#%{}^~\[\]`]/g, "").replace(/\s+/g, " ").trim().slice(0, 40) || "사진";
  return `${clean}(${date.slice(5, 7)}${date.slice(8, 10)})_${n}.jpg`;
}

// ───────── 날짜 ─────────
export const ymd = (d: Date) => d.toLocaleDateString("sv-SE"); // YYYY-MM-DD (기기 시간대)
export const today = () => ymd(new Date());
export function monthRange(year: number, month0: number) {
  return { from: ymd(new Date(year, month0, 1)), to: ymd(new Date(year, month0 + 1, 0)) };
}
export function addMonths(year: number, month0: number, delta: number) {
  const d = new Date(year, month0 + delta, 1);
  return { year: d.getFullYear(), month0: d.getMonth() };
}
const WEEK = ["일", "월", "화", "수", "목", "금", "토"];
export function dateLabel(s: string) {
  const [y, m, d] = s.split("-").map(Number);
  const w = WEEK[new Date(y, m - 1, d).getDay()];
  return `${m}월 ${d}일 (${w})`;
}

// ───────── 숫자 ─────────
export const won = (n: number) => `${Math.round(n).toLocaleString("ko-KR")}원`;
export const num = (n: number) => Math.round(n).toLocaleString("ko-KR");
export const parseAmount = (s: string) => Number(String(s).replace(/[^\d]/g, "")) || 0;

// ───────── 메타 조회 ─────────
export const nameOf = (list: Ref[], id: string) => list.find((x) => x.id === id)?.name || "?";
export const namesOf = (list: Ref[], ids: string[]) => ids.map((id) => nameOf(list, id));
export const idByName = (list: Ref[], name: string) => list.find((x) => x.name === name)?.id;

export type Kind = "expense" | "income" | "transfer" | "other";
export function kindOf(tx: Tx, meta: Meta): Kind {
  const names = namesOf(meta.types, tx.typeIds).join(",");
  if (names.includes("지출")) return "expense";
  if (names.includes("수입")) return "income";
  if (names.includes("이체") || names.includes("적금") || names.includes("예금")) return "transfer";
  return "other";
}
export const isSpend = (tx: Tx, meta: Meta) => kindOf(tx, meta) === "expense";
