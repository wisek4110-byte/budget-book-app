"use client";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api, photoName, uploadPhoto } from "@/lib/client";
import { DEFAULT_SETTINGS } from "@/lib/defaults";
import type { Meta, Settings, Tx, TxInput } from "@/lib/types";

// photos는 첫 번째 거래(이체면 출금 쪽) 페이지 본문에 붙음
export type RecordOpts = { photos?: Blob[]; onProgress?: (msg: string) => void };
export type ToastAction = { label: string; onClick: () => void };
type Toast = { msg: string; err?: boolean; action?: ToastAction; id: number } | null;

type Ctx = {
  meta: Meta;
  settings: Settings;
  saveSettings: (s: Settings) => Promise<void>;
  toast: (msg: string, err?: boolean, action?: ToastAction) => void;
  record: (entries: TxInput[], label: string, opts?: RecordOpts) => Promise<boolean>; // 기록(+사진) + 실행취소 토스트
  version: number; // 데이터가 바뀌면 증가 → 각 탭이 다시 불러옴
  bump: () => void;
  editTx: (tx: Tx) => void;
  newTx: () => void;
  reloadMeta: () => Promise<void>; // 노션에서 계좌 목록 등을 다시 읽음 (계좌 추가 후)
};

export const AppCtx = createContext<Ctx>(null as any);
export const useApp = () => useContext(AppCtx);

const LS = "bb-settings";

export function useSettingsLoader(meta: Meta | null) {
  const [settings, setSettings] = useState<Settings | null>(null);

  useEffect(() => {
    if (!meta) return;
    let local: Settings | null = null;
    try {
      const raw = localStorage.getItem(LS);
      if (raw) local = JSON.parse(raw);
    } catch {}
    setSettings(local || DEFAULT_SETTINGS);
    if (meta.settingsInNotion) {
      api<{ settings: Settings | null }>("/api/settings")
        .then((r) => {
          if (r.settings) {
            setSettings(r.settings);
            localStorage.setItem(LS, JSON.stringify(r.settings));
          }
        })
        .catch(() => {});
    }
  }, [meta]);

  const save = useCallback(
    async (s: Settings) => {
      setSettings(s);
      localStorage.setItem(LS, JSON.stringify(s));
      if (meta?.settingsInNotion) await api("/api/settings", { method: "PUT", body: JSON.stringify(s) });
    },
    [meta]
  );

  return { settings, save };
}

export function useToast() {
  const [toast, setToast] = useState<Toast>(null);
  useEffect(() => {
    if (!toast) return;
    // 실행취소 버튼이 있으면 누를 시간을 넉넉히 줌
    const t = setTimeout(() => setToast(null), toast.action ? 6000 : toast.err ? 4500 : 2400);
    return () => clearTimeout(t);
  }, [toast]);
  const show = useCallback((msg: string, err?: boolean, action?: ToastAction) => setToast({ msg, err, action, id: Date.now() }), []);
  const hide = useCallback(() => setToast(null), []);
  return { toast, show, hide };
}

export const haptic = (ms = 12) => {
  try {
    navigator.vibrate?.(ms);
  } catch {}
};

// 노션에 기록하고 '실행취소' 토스트를 띄움. 성공 여부 반환
export function useRecorder(show: Ctx["toast"], bump: () => void) {
  return useCallback(
    async (entries: TxInput[], label: string, opts: RecordOpts = {}) => {
      try {
        const created = await api<Tx[]>("/api/transactions", { method: "POST", body: JSON.stringify({ entries }) });
        const photos = opts.photos || [];
        let failed = 0;
        let lastErr = "";
        for (let i = 0; i < photos.length && created[0]; i++) {
          opts.onProgress?.(`사진 올리는 중 ${i + 1}/${photos.length}`);
          try {
            await uploadPhoto(created[0].id, photos[i], photoName(entries[0].title, entries[0].date, i + 1));
          } catch (e: any) {
            failed++;
            lastErr = e.message;
          }
        }
        haptic();
        bump();
        const msg = failed
          ? `${label} 기록했지만 사진 ${failed}장을 올리지 못했어요${lastErr ? ` (${lastErr})` : ""}`
          : `${label} 기록했어요${photos.length ? ` · 사진 ${photos.length}장` : ""}`;
        show(msg, failed > 0, {
          label: "실행취소",
          onClick: async () => {
            try {
              for (const t of created) await api(`/api/transactions/${t.id}`, { method: "DELETE" });
              bump();
              show("기록을 취소했어요");
            } catch (e: any) {
              show(e.message, true);
            }
          },
        });
        return true;
      } catch (e: any) {
        show(e.message, true);
        return false;
      }
    },
    [show, bump]
  );
}
