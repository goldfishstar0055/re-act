/**
 * Pure state transitions on AppData. The React store and (later) the
 * Supabase repository both build on these so behaviour stays identical.
 */
import type { AnalysisResult } from "../analysis/schema";
import type { AppData, Author, Challenge, Link, LinkType, Note, NoteVersion, RecordKind } from "../types";
import { activeLinks, ancestors, childrenOf, parentsOf } from "../selectors";
import { addDays, nowIso, toDateKey, uid } from "../utils";

export interface RecordInput {
  title?: string;
  body: string;
  recordedOn: string;
  themeIds: string[];
  tags: string[];
  emotion?: string;
  userLesson?: string;
  kind?: RecordKind;
}

function version(note: Note, changedBy: Author, reason: NoteVersion["reason"]): NoteVersion {
  return {
    id: uid("v"),
    noteId: note.id,
    body: note.body,
    title: note.title,
    changedBy,
    reason,
    at: nowIso(),
  };
}

/* ---------------- themes ---------------- */

export function createTheme(d: AppData, name: string): [AppData, string] {
  const id = uid("t");
  return [{ ...d, themes: [...d.themes, { id, name: name.trim(), createdAt: nowIso() }] }, id];
}

export function renameTheme(d: AppData, id: string, name: string): AppData {
  return { ...d, themes: d.themes.map((t) => (t.id === id ? { ...t, name: name.trim() } : t)) };
}

export function deleteTheme(d: AppData, id: string): AppData {
  return {
    ...d,
    themes: d.themes.filter((t) => t.id !== id),
    notes: d.notes.map((n) => (n.themeIds.includes(id) ? { ...n, themeIds: n.themeIds.filter((x) => x !== id) } : n)),
  };
}

/* ---------------- notes ---------------- */

export function createRecord(d: AppData, input: RecordInput, analysisStatus: NonNullable<Note["analysis"]>["status"]): [AppData, string] {
  const id = uid("r");
  const at = nowIso();
  const firstLine = input.body.trim().split("\n")[0];
  const note: Note = {
    id,
    type: "record",
    title: input.title?.trim() || (firstLine.length > 24 ? firstLine.slice(0, 24) + "…" : firstLine),
    body: input.body,
    themeIds: input.themeIds,
    tags: input.tags,
    createdBy: "user",
    createdAt: at,
    updatedAt: at,
    recordedOn: input.recordedOn,
    emotion: input.emotion?.trim() || undefined,
    userLesson: input.userLesson?.trim() || undefined,
    kind: input.kind ?? "diary",
    analysis: { status: analysisStatus },
  };
  return [{ ...d, notes: [...d.notes, note] }, id];
}

/** Create a lesson / principle directly (user input). */
export function createLessonNote(
  d: AppData,
  type: "lesson" | "principle",
  input: { title: string; body: string; themeIds: string[]; tags: string[]; parentId?: string },
  author: Author = "user",
): [AppData, string] {
  const id = uid(type === "lesson" ? "l" : "p");
  const at = nowIso();
  const note: Note = {
    id,
    type,
    title: input.title.trim() || input.body.slice(0, 16),
    body: input.body.trim(),
    themeIds: input.themeIds,
    tags: input.tags,
    createdBy: author,
    createdAt: at,
    updatedAt: at,
  };
  let next: AppData = { ...d, notes: [...d.notes, note], versions: [...d.versions, version(note, author, "created")] };
  if (input.parentId) next = addLink(next, id, input.parentId, "derived", author, "本人が設定");
  return [next, id];
}

export function updateNote(d: AppData, id: string, patch: Partial<Note>, by: Author = "user"): AppData {
  const notes = d.notes.map((n) => (n.id === id ? { ...n, ...patch, updatedAt: nowIso() } : n));
  const updated = notes.find((n) => n.id === id);
  const prev = d.notes.find((n) => n.id === id);
  let versions = d.versions;
  if (updated && prev && updated.type !== "record" && (prev.body !== updated.body || prev.title !== updated.title)) {
    versions = [...versions, version(updated, by, "edited")];
  }
  return { ...d, notes, versions };
}

/**
 * Delete a note. For a record, generated (AI / demo) lessons and principles
 * that only existed because of this record are deleted as well.
 */
export function deleteNote(d: AppData, id: string): AppData {
  const remove = new Set<string>([id]);
  const note = d.notes.find((n) => n.id === id);
  if (note?.type === "record") {
    const links = activeLinks(d);
    // generated lessons whose only source record is this one
    const lessons = parentsOf(d, id, links).filter((pid) => {
      const p = d.notes.find((n) => n.id === pid);
      if (!p || p.type !== "lesson" || p.createdBy === "user" || p.createdBy === "sample") return false;
      const otherSources = childrenOf(d, pid, links).filter((c) => c !== id);
      return otherSources.length === 0;
    });
    lessons.forEach((l) => remove.add(l));
    // generated principles left without any child
    for (const l of lessons) {
      for (const pid of parentsOf(d, l, links)) {
        const p = d.notes.find((n) => n.id === pid);
        if (!p || p.createdBy === "user" || p.createdBy === "sample") continue;
        const rest = childrenOf(d, pid, links).filter((c) => !remove.has(c));
        if (rest.length === 0) remove.add(pid);
      }
    }
  }
  const challenges = d.challenges
    .map((c) => ({ ...c, noteIds: c.noteIds.filter((n) => !remove.has(n)) }))
    // drop suggestions/plans that lost every lesson; keep done ones as history
    .filter((c) => c.noteIds.length > 0 || c.status === "done");
  const keptChallengeIds = new Set(challenges.map((c) => c.id));
  return {
    ...d,
    notes: d.notes.filter((n) => !remove.has(n.id)),
    links: d.links.filter((l) => !remove.has(l.sourceId) && !remove.has(l.targetId)),
    versions: d.versions.filter((v) => !remove.has(v.noteId)),
    challenges,
    reflections: d.reflections
      .filter((r) => keptChallengeIds.has(r.challengeId))
      .map((r) => (r.recordId && remove.has(r.recordId) ? { ...r, recordId: undefined } : r)),
  };
}

/* ---------------- links ---------------- */

function samePair(l: Link, s: string, t: string, type: LinkType): boolean {
  if (l.sourceId === s && l.targetId === t) return true;
  const symmetric = type === "related" || type === "contradicts";
  return symmetric && l.sourceId === t && l.targetId === s;
}

/**
 * Adds a link. Generated links (ai/demo) are NOT created when the user
 * explicitly removed the same relation before.
 */
export function addLink(d: AppData, s: string, t: string, type: LinkType, by: Author, reason?: string): AppData {
  if (s === t) return d;
  const existing = d.links.filter((l) => samePair(l, s, t, type));
  if (existing.some((l) => l.status === "active" && l.type === type)) return d;
  if (by !== "user" && existing.some((l) => l.status === "removed")) return d;
  // a user re-adding a link revives it
  const removed = existing.find((l) => l.status === "removed" && l.type === type);
  if (removed) {
    return {
      ...d,
      links: d.links.map((l) => (l.id === removed.id ? { ...l, status: "active", createdBy: by, reason } : l)),
    };
  }
  // avoid cycles in the hierarchy
  if (type === "derived" && ancestors(d, t).has(s)) return d;
  const link: Link = { id: uid("k"), sourceId: s, targetId: t, type, reason, createdBy: by, createdAt: nowIso(), status: "active" };
  return { ...d, links: [...d.links, link] };
}

export function removeLink(d: AppData, id: string): AppData {
  return { ...d, links: d.links.map((l) => (l.id === id ? { ...l, status: "removed" } : l)) };
}

/* ---------------- analysis ---------------- */

/** Apply a (validated) analysis result to a saved record. The record's text is never modified. */
export function applyAnalysis(d: AppData, recordId: string, result: AnalysisResult, mode: "ai" | "demo"): [AppData, string[]] {
  const record = d.notes.find((n) => n.id === recordId);
  if (!record) return [d, []];
  let next = d;
  const at = nowIso();
  const suggested: string[] = [];
  const author: Author = mode;
  const tomorrow = addDays(toDateKey(), 1);

  const newPrinciple = (title: string, text: string, themeIds: string[], reason: NoteVersion["reason"]): string => {
    const id = uid("p");
    const note: Note = {
      id,
      type: "principle",
      title: title || text.slice(0, 16),
      body: text,
      themeIds,
      tags: [],
      createdBy: author,
      createdAt: at,
      updatedAt: at,
    };
    next = { ...next, notes: [...next.notes, note], versions: [...next.versions, version(note, author, reason)] };
    return id;
  };

  for (const l of result.lessons) {
    const lessonId = uid("l");
    const lesson: Note = {
      id: lessonId,
      type: "lesson",
      title: l.title || l.text.slice(0, 16),
      body: l.text,
      themeIds: record.themeIds,
      tags: record.tags,
      createdBy: l.fromUser ? "user" : author,
      createdAt: at,
      updatedAt: at,
    };
    next = {
      ...next,
      notes: [...next.notes, lesson],
      versions: [...next.versions, version(lesson, lesson.createdBy, l.fromUser ? "created" : "generated")],
    };
    next = addLink(next, recordId, lessonId, "derived", author, l.evidence);

    const rel = l.relation;
    const targets = rel.targetIds.map((id) => next.notes.find((n) => n.id === id)).filter(Boolean) as Note[];
    switch (rel.type) {
      case "link_existing": {
        for (const t of targets) {
          if (t.type === "principle") {
            next = addLink(next, lessonId, t.id, "derived", author, rel.reason);
          } else if (t.type === "lesson") {
            next = addLink(next, lessonId, t.id, "related", author, rel.reason);
            for (const p of parentsOf(next, t.id)) next = addLink(next, lessonId, p, "derived", author, rel.reason);
          }
        }
        break;
      }
      case "merge": {
        const themeIds = [...new Set([...record.themeIds, ...targets.flatMap((t) => t.themeIds)])];
        const pid = newPrinciple(l.principle.title, l.principle.text || l.text, themeIds, "merged");
        for (const t of targets) next = addLink(next, t.id, pid, "merged_into", author, rel.reason);
        next = addLink(next, lessonId, pid, "derived", author, rel.reason);
        break;
      }
      case "contradict": {
        const pid = newPrinciple(l.principle.title, l.principle.text || l.text, record.themeIds, "generated");
        next = addLink(next, lessonId, pid, "derived", author, "抽象化");
        for (const t of targets) next = addLink(next, pid, t.id, "contradicts", author, rel.reason);
        break;
      }
      case "create_new":
      case "unrelated":
      default: {
        if (l.principle.text) {
          const pid = newPrinciple(l.principle.title, l.principle.text, record.themeIds, "generated");
          next = addLink(next, lessonId, pid, "derived", author, "抽象化");
        }
      }
    }

    for (const c of l.challenges) {
      const ch: Challenge = {
        id: uid("c"),
        noteIds: [lessonId],
        action: c.action,
        reason: c.reason,
        scheduledOn: tomorrow,
        status: "suggested",
        createdAt: at,
        createdBy: author,
        origin: record.kind === "reflection" ? "reflection" : "new_lesson",
      };
      next = { ...next, challenges: [...next.challenges, ch] };
      suggested.push(ch.id);
    }
  }

  next = {
    ...next,
    notes: next.notes.map((n) =>
      n.id === recordId
        ? {
            ...n,
            analysis: {
              status: result.outcome === "no_lesson" ? "no_lesson" : "done",
              mode,
              at,
              extracted: result.extracted,
            },
          }
        : n,
    ),
  };
  return [next, suggested];
}

export function setAnalysisStatus(d: AppData, recordId: string, analysis: Note["analysis"]): AppData {
  return { ...d, notes: d.notes.map((n) => (n.id === recordId ? { ...n, analysis } : n)) };
}

/* ---------------- challenges ---------------- */

export function addChallenge(d: AppData, c: Omit<Challenge, "id" | "createdAt">): [AppData, string] {
  const id = uid("c");
  return [{ ...d, challenges: [...d.challenges, { ...c, id, createdAt: nowIso() }] }, id];
}

export function updateChallenge(d: AppData, id: string, patch: Partial<Challenge>): AppData {
  return { ...d, challenges: d.challenges.map((c) => (c.id === id ? { ...c, ...patch } : c)) };
}

/** Toggle done / planned. A challenge is counted at most once. */
export function toggleChallenge(d: AppData, id: string): AppData {
  return {
    ...d,
    challenges: d.challenges.map((c) => {
      if (c.id !== id) return c;
      if (c.status === "done") return { ...c, status: "planned", doneAt: undefined };
      return { ...c, status: "done", doneAt: nowIso() };
    }),
  };
}

export function addReflection(d: AppData, challengeId: string, text: string, saveAsRecord: boolean): AppData {
  const ch = d.challenges.find((c) => c.id === challengeId);
  if (!ch || !text.trim()) return d;
  let next = d;
  let recordId: string | undefined;
  if (saveAsRecord) {
    const lessonThemes = [...new Set(ch.noteIds.flatMap((id) => d.notes.find((n) => n.id === id)?.themeIds ?? []))];
    const [n2, rid] = createRecord(
      next,
      {
        title: `実践の振り返り：${ch.action.slice(0, 18)}`,
        body: text,
        recordedOn: toDateKey(),
        themeIds: lessonThemes,
        tags: ["実践"],
        kind: "reflection",
      },
      "skipped",
    );
    next = n2;
    recordId = rid;
    for (const nid of ch.noteIds) next = addLink(next, rid, nid, "derived", "user", "実践後の振り返り");
  }
  return {
    ...next,
    reflections: [...next.reflections, { id: uid("rf"), challengeId, text: text.trim(), createdAt: nowIso(), recordId }],
  };
}
