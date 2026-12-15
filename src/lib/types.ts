/**
 * RE:ACT data model.
 * Mirrors supabase/schema.sql so the local (demo) store and the cloud store
 * can share the same shapes.
 */

export type NoteType = "principle" | "lesson" | "record";

/** Who produced a piece of content. "demo" = rule-based demo classifier, NOT an AI. */
export type Author = "user" | "ai" | "demo" | "sample";

export type RecordKind =
  | "diary"
  | "reading"
  | "class"
  | "reflection"
  | "event"
  | "idea"
  | "other";

export interface Theme {
  id: string;
  name: string;
  createdAt: string;
  isSample?: boolean;
}

export interface Note {
  id: string;
  type: NoteType;
  title: string;
  /** Record: original text (never rewritten by AI). Lesson / principle: the lesson text. */
  body: string;
  themeIds: string[];
  tags: string[];
  createdBy: Author;
  createdAt: string;
  updatedAt: string;
  /** Record date (YYYY-MM-DD) */
  recordedOn?: string;
  /** Record only */
  kind?: RecordKind;
  /** Record only: emotion the user explicitly wrote */
  emotion?: string;
  /** Record only: lesson the user wrote themselves */
  userLesson?: string;
  /** Analysis state for records */
  analysis?: {
    status: "none" | "pending" | "done" | "failed" | "no_lesson" | "skipped";
    mode?: "ai" | "demo";
    error?: string;
    at?: string;
    extracted?: { events: string[]; statedEmotions: string[]; insights: string[] };
  };
  isSample?: boolean;
}

export type LinkType =
  /** child -> parent in the abstraction hierarchy (record->lesson, lesson->principle) */
  | "derived"
  /** loose association */
  | "related"
  /** clear contradiction (drawn as red dashed line) */
  | "contradicts"
  /** old principle -> new unified principle */
  | "merged_into";

export interface Link {
  id: string;
  sourceId: string;
  targetId: string;
  type: LinkType;
  reason?: string;
  createdBy: Author;
  createdAt: string;
  /** "removed" links are kept so AI will not silently recreate them. */
  status: "active" | "removed";
  isSample?: boolean;
}

export interface NoteVersion {
  id: string;
  noteId: string;
  body: string;
  title: string;
  changedBy: Author;
  reason: "created" | "edited" | "merged" | "generated";
  at: string;
}

export type ChallengeStatus = "suggested" | "planned" | "done" | "rejected";

export type ChallengeOrigin = "reflection" | "new_lesson" | "stale_lesson" | "repeat" | "manual";

export interface Challenge {
  id: string;
  /** lesson / principle note ids this action puts into practice */
  noteIds: string[];
  action: string;
  scheduledOn: string; // YYYY-MM-DD
  status: ChallengeStatus;
  doneAt?: string;
  createdAt: string;
  createdBy: Author;
  origin: ChallengeOrigin;
  reason?: string;
  isSample?: boolean;
}

export interface Reflection {
  id: string;
  challengeId: string;
  text: string;
  createdAt: string;
  /** record note created from this reflection, if any */
  recordId?: string;
  isSample?: boolean;
}

export type AnalysisMode = "manual" | "demo" | "ai";

export interface Settings {
  dailyChallengeLimit: number;
  analysisMode: AnalysisMode;
  /** User consented to sending record text to the external AI provider */
  aiConsent: boolean;
  showSample: boolean;
}

export interface AppData {
  version: 1;
  themes: Theme[];
  notes: Note[];
  links: Link[];
  versions: NoteVersion[];
  challenges: Challenge[];
  reflections: Reflection[];
  settings: Settings;
}

export const NOTE_TYPE_LABEL: Record<NoteType | "theme", string> = {
  theme: "Theme",
  principle: "Principle",
  lesson: "Lesson",
  record: "Record",
};

export const NOTE_TYPE_LABEL_JA: Record<NoteType | "theme", string> = {
  theme: "テーマ",
  principle: "共通教訓",
  lesson: "個別教訓",
  record: "記録",
};

export const RECORD_KIND_LABEL: Record<RecordKind, string> = {
  diary: "日記",
  reading: "読書記録",
  class: "授業メモ",
  reflection: "リフレクション",
  event: "出来事",
  idea: "アイデア",
  other: "その他",
};

export const AUTHOR_LABEL: Record<Author, string> = {
  user: "本人",
  ai: "AI",
  demo: "簡易分類（デモ）",
  sample: "サンプル",
};
