"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { AppData, Settings } from "../types";
import { EMPTY_DATA, initialData, LocalRepository, type Repository } from "./repository";
import * as M from "./mutations";
import { visibleData } from "../selectors";
import { runDemoAnalysis } from "../analysis/demo-analyzer";
import { AnalysisResultSchema, sanitizeResult, type AnalysisInput, type AnalysisResult } from "../analysis/schema";
import { buildSampleData } from "../sample-data";
import { similarity } from "../utils";

export type ModalState =
  | { kind: "none" }
  | { kind: "newNote"; themeId?: string }
  | { kind: "theme"; themeId?: string }
  | { kind: "settings" }
  | { kind: "search" };

export interface Toast {
  id: number;
  text: string;
  tone: "info" | "error";
}

export interface AnalyzeOutcome {
  ok: boolean;
  mode: "ai" | "demo" | "manual";
  result?: AnalysisResult;
  suggestedChallengeIds: string[];
  error?: string;
}

interface Store {
  hydrated: boolean;
  /** raw data (incl. hidden samples) */
  raw: AppData;
  /** data visible in the UI */
  data: AppData;
  aiAvailable: boolean | null;
  update: (fn: (d: AppData) => AppData) => void;
  /** run a mutation that returns [data, value] and get the value back */
  run: <T>(fn: (d: AppData) => [AppData, T]) => T;
  analyzeRecord: (recordId: string) => Promise<AnalyzeOutcome>;
  setSettings: (patch: Partial<Settings>) => void;
  restoreSamples: () => void;
  removeSamples: () => void;
  resetAll: () => void;

  selectedThemeId: string | null;
  setSelectedThemeId: (id: string | null) => void;
  selectedNoteId: string | null;
  setSelectedNoteId: (id: string | null) => void;
  modal: ModalState;
  setModal: (m: ModalState) => void;
  toasts: Toast[];
  toast: (text: string, tone?: Toast["tone"]) => void;
}

const Ctx = createContext<Store | null>(null);

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error("useStore must be used inside <StoreProvider>");
  return s;
}

/** Pick the existing lessons most likely to be related, to keep the AI payload small. */
function pickCandidates(d: AppData, recordId: string): AnalysisInput["candidates"] {
  const rec = d.notes.find((n) => n.id === recordId);
  if (!rec) return [];
  const query = `${rec.title} ${rec.body} ${rec.userLesson ?? ""}`;
  return d.notes
    .filter((n) => n.type === "principle" || n.type === "lesson")
    .map((n) => {
      let s = similarity(query, n.body);
      if (n.themeIds.some((t) => rec.themeIds.includes(t))) s += 0.15;
      if (n.tags.some((t) => rec.tags.includes(t))) s += 0.1;
      if (n.type === "principle") s += 0.05;
      return { n, s };
    })
    .sort((a, b) => b.s - a.s)
    .slice(0, 24)
    .map(({ n }) => ({ id: n.id, type: n.type as "principle" | "lesson", text: n.body.slice(0, 300) }));
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const repo = useRef<Repository | null>(null);
  const [raw, setRaw] = useState<AppData>(EMPTY_DATA);
  const [hydrated, setHydrated] = useState(false);
  const [aiAvailable, setAiAvailable] = useState<boolean | null>(null);
  const [selectedThemeId, setSelectedThemeId] = useState<string | null>(null);
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [modal, setModal] = useState<ModalState>({ kind: "none" });
  const [toasts, setToasts] = useState<Toast[]>([]);
  const dataRef = useRef(raw);

  const toast = useCallback((text: string, tone: Toast["tone"] = "info") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, text, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3600);
  }, []);

  useEffect(() => {
    repo.current = new LocalRepository();
    const loaded = repo.current.load();
    dataRef.current = loaded;
    setRaw(loaded);
    setHydrated(true);
    fetch("/api/status")
      .then((r) => r.json())
      .then((j: { aiAvailable: boolean }) => setAiAvailable(!!j.aiAvailable))
      .catch(() => setAiAvailable(false));
  }, []);

  const commit = useCallback(
    (next: AppData) => {
      dataRef.current = next;
      setRaw(next);
      try {
        repo.current?.save(next);
      } catch (e) {
        toast((e as Error).message, "error");
      }
    },
    [toast],
  );

  const update = useCallback((fn: (d: AppData) => AppData) => commit(fn(dataRef.current)), [commit]);

  const run = useCallback(
    <T,>(fn: (d: AppData) => [AppData, T]): T => {
      const [next, value] = fn(dataRef.current);
      commit(next);
      return value;
    },
    [commit],
  );

  const analyzeRecord = useCallback(
    async (recordId: string): Promise<AnalyzeOutcome> => {
      const d = dataRef.current;
      const rec = d.notes.find((n) => n.id === recordId);
      if (!rec) return { ok: false, mode: "manual", suggestedChallengeIds: [], error: "記録が見つかりません" };
      const mode = d.settings.analysisMode;
      if (mode === "manual") {
        commit(M.setAnalysisStatus(d, recordId, { status: "skipped" }));
        return { ok: true, mode: "manual", suggestedChallengeIds: [] };
      }
      const vd = visibleData(d);
      const input: AnalysisInput = {
        record: {
          title: rec.title,
          body: rec.body,
          userLesson: rec.userLesson,
          emotion: rec.emotion,
          tags: rec.tags,
          themeName: d.themes.find((t) => rec.themeIds.includes(t.id))?.name,
        },
        candidates: pickCandidates(vd, recordId),
      };
      const useAi = mode === "ai" && d.settings.aiConsent && aiAvailable;
      commit(M.setAnalysisStatus(d, recordId, { status: "pending", mode: useAi ? "ai" : "demo" }));
      try {
        let result: AnalysisResult;
        if (useAi) {
          const res = await fetch("/api/analyze", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(input),
          });
          const json = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(json?.error ?? `AI分析に失敗しました (${res.status})`);
          // validate again on the client: never trust the network blindly
          result = sanitizeResult(AnalysisResultSchema.parse(json.result), input);
        } else {
          await new Promise((r) => setTimeout(r, 450));
          result = sanitizeResult(runDemoAnalysis(input), input);
        }
        const [next, suggested] = M.applyAnalysis(dataRef.current, recordId, result, useAi ? "ai" : "demo");
        commit(next);
        return { ok: true, mode: useAi ? "ai" : "demo", result, suggestedChallengeIds: suggested };
      } catch (e) {
        const msg = (e as Error).message || "分析に失敗しました";
        commit(M.setAnalysisStatus(dataRef.current, recordId, { status: "failed", error: msg, mode: useAi ? "ai" : "demo" }));
        return { ok: false, mode: useAi ? "ai" : "demo", suggestedChallengeIds: [], error: msg };
      }
    },
    [aiAvailable, commit],
  );

  const setSettings = useCallback(
    (patch: Partial<Settings>) => update((d) => ({ ...d, settings: { ...d.settings, ...patch } })),
    [update],
  );

  const restoreSamples = useCallback(() => {
    update((d) => {
      const s = buildSampleData();
      const strip = <T extends { isSample?: boolean }>(xs: T[]) => xs.filter((x) => !x.isSample);
      return {
        ...d,
        themes: [...s.themes, ...strip(d.themes)],
        notes: [...s.notes, ...strip(d.notes)],
        links: [...s.links, ...strip(d.links)],
        versions: [...s.versions, ...d.versions.filter((v) => !v.id.startsWith("s_v_"))],
        challenges: [...s.challenges, ...strip(d.challenges)],
        reflections: [...s.reflections, ...strip(d.reflections)],
        settings: { ...d.settings, showSample: true },
      };
    });
  }, [update]);

  const removeSamples = useCallback(() => {
    update((d) => {
      const strip = <T extends { isSample?: boolean }>(xs: T[]) => xs.filter((x) => !x.isSample);
      const sampleIds = new Set(d.notes.filter((n) => n.isSample).map((n) => n.id));
      const sampleThemes = new Set(d.themes.filter((t) => t.isSample).map((t) => t.id));
      return {
        ...d,
        themes: strip(d.themes),
        notes: strip(d.notes).map((n) => ({ ...n, themeIds: n.themeIds.filter((t) => !sampleThemes.has(t)) })),
        links: strip(d.links).filter((l) => !sampleIds.has(l.sourceId) && !sampleIds.has(l.targetId)),
        versions: d.versions.filter((v) => !sampleIds.has(v.noteId)),
        challenges: strip(d.challenges).map((c) => ({ ...c, noteIds: c.noteIds.filter((x) => !sampleIds.has(x)) })),
        reflections: strip(d.reflections),
      };
    });
  }, [update]);

  const resetAll = useCallback(() => {
    repo.current?.clear();
    commit(initialData());
    setSelectedNoteId(null);
    setSelectedThemeId(null);
  }, [commit]);

  const data = useMemo(() => visibleData(raw), [raw]);

  const value: Store = {
    hydrated,
    raw,
    data,
    aiAvailable,
    update,
    run,
    analyzeRecord,
    setSettings,
    restoreSamples,
    removeSamples,
    resetAll,
    selectedThemeId,
    setSelectedThemeId,
    selectedNoteId,
    setSelectedNoteId,
    modal,
    setModal,
    toasts,
    toast,
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
