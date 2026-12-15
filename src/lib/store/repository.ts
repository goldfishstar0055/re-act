import type { AppData, Settings } from "../types";
import { buildSampleData } from "../sample-data";

/**
 * Persistence boundary. The prototype ships LocalRepository (browser
 * localStorage, used in demo / manual / AI-without-cloud mode).
 * A SupabaseRepository implementing the same interface is planned for Phase 4
 * (see supabase/schema.sql).
 */
export interface Repository {
  load(): AppData;
  save(data: AppData): void;
  clear(): void;
}

export const DEFAULT_SETTINGS: Settings = {
  dailyChallengeLimit: 3,
  analysisMode: "demo",
  aiConsent: false,
  showSample: true,
};

/** Placeholder used before hydration (no time-dependent values, safe to prerender). */
export const EMPTY_DATA: AppData = {
  version: 1,
  themes: [],
  notes: [],
  links: [],
  versions: [],
  challenges: [],
  reflections: [],
  settings: { ...DEFAULT_SETTINGS },
};

export function initialData(): AppData {
  return { version: 1, ...buildSampleData(), settings: { ...DEFAULT_SETTINGS } };
}

const KEY = "re-act:data:v1";

export class LocalRepository implements Repository {
  load(): AppData {
    if (typeof window === "undefined") return initialData();
    try {
      const raw = window.localStorage.getItem(KEY);
      if (!raw) return initialData();
      const parsed = JSON.parse(raw) as AppData;
      if (parsed?.version !== 1) return initialData();
      return { ...parsed, settings: { ...DEFAULT_SETTINGS, ...parsed.settings } };
    } catch {
      return initialData();
    }
  }
  save(data: AppData): void {
    try {
      window.localStorage.setItem(KEY, JSON.stringify(data));
    } catch {
      // quota exceeded etc. — surfaced by the store
      throw new Error("ブラウザへの保存に失敗しました（容量不足の可能性があります）");
    }
  }
  clear(): void {
    window.localStorage.removeItem(KEY);
  }
}
