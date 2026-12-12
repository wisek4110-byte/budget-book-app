"use client";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api } from "@/lib/client";
import { DEFAULT_SETTINGS } from "@/lib/defaults";
import type { Meta, Settings, Tx } from "@/lib/types";

type Toast = { msg: string; err?: boolean } | null;

type Ctx = {
  meta: Meta;
  settings: Settings;
  saveSettings: (s: Settings) => Promise<void>;
  toast: (msg: string, err?: boolean) => void;
  version: number; // 데이터가 바뀌면 증가 → 각 탭이 다시 불러옴
  bump: () => void;
  editTx: (tx: Tx) => void;
  newTx: () => void;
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
    const t = setTimeout(() => setToast(null), toast.err ? 4000 : 2200);
    return () => clearTimeout(t);
  }, [toast]);
  const show = useCallback((msg: string, err?: boolean) => setToast({ msg, err }), []);
  return { toast, show };
}
