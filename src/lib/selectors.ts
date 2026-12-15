import type { AppData, Challenge, Link, Note } from "./types";
import { daysBetween, toDateKey } from "./utils";

/** Data the UI should currently see (sample data can be hidden). */
export function visibleData(d: AppData): AppData {
  if (d.settings.showSample) return d;
  return {
    ...d,
    themes: d.themes.filter((x) => !x.isSample),
    notes: d.notes.filter((x) => !x.isSample),
    links: d.links.filter((x) => !x.isSample),
    challenges: d.challenges.filter((x) => !x.isSample),
    reflections: d.reflections.filter((x) => !x.isSample),
  };
}

export function activeLinks(d: AppData): Link[] {
  const ids = new Set(d.notes.map((n) => n.id));
  return d.links.filter((l) => l.status === "active" && ids.has(l.sourceId) && ids.has(l.targetId));
}

export function noteMap(d: AppData): Map<string, Note> {
  return new Map(d.notes.map((n) => [n.id, n]));
}

/** Parents in the hierarchy (derived links: child -> parent). */
export function parentsOf(d: AppData, id: string, links = activeLinks(d)): string[] {
  return links.filter((l) => l.type === "derived" && l.sourceId === id).map((l) => l.targetId);
}

export function childrenOf(d: AppData, id: string, links = activeLinks(d)): string[] {
  return links.filter((l) => l.type === "derived" && l.targetId === id).map((l) => l.sourceId);
}

/** Principle ids that were merged into id (old -> new). */
export function mergedFrom(d: AppData, id: string, links = activeLinks(d)): string[] {
  return links.filter((l) => l.type === "merged_into" && l.targetId === id).map((l) => l.sourceId);
}

export function mergedInto(d: AppData, id: string, links = activeLinks(d)): string | undefined {
  return links.find((l) => l.type === "merged_into" && l.sourceId === id)?.targetId;
}

/**
 * All descendant note ids following derived links downward
 * (and through merged principles), without double counting.
 */
export function descendants(d: AppData, id: string, links = activeLinks(d)): Set<string> {
  const out = new Set<string>();
  const stack = [id];
  while (stack.length) {
    const cur = stack.pop()!;
    for (const l of links) {
      if ((l.type === "derived" || l.type === "merged_into") && l.targetId === cur && !out.has(l.sourceId)) {
        out.add(l.sourceId);
        stack.push(l.sourceId);
      }
    }
  }
  return out;
}

export function ancestors(d: AppData, id: string, links = activeLinks(d)): Set<string> {
  const out = new Set<string>();
  const stack = [id];
  while (stack.length) {
    const cur = stack.pop()!;
    for (const l of links) {
      if ((l.type === "derived" || l.type === "merged_into") && l.sourceId === cur && !out.has(l.targetId)) {
        out.add(l.targetId);
        stack.push(l.targetId);
      }
    }
  }
  return out;
}

/** Unique source records behind a note (a record counts itself). */
export function sourceRecords(d: AppData, id: string, links = activeLinks(d)): string[] {
  const nm = noteMap(d);
  const self = nm.get(id);
  if (self?.type === "record") return [id];
  return [...descendants(d, id, links)].filter((x) => nm.get(x)?.type === "record");
}

/** Challenges that put this note into practice (directly or via descendant lessons). */
export function challengesFor(d: AppData, id: string, links = activeLinks(d)): Challenge[] {
  const nm = noteMap(d);
  const note = nm.get(id);
  const ids = new Set([id]);
  if (note?.type === "principle") for (const x of descendants(d, id, links)) ids.add(x);
  if (note?.type === "record") for (const x of ancestors(d, id, links)) if (nm.get(x)?.type === "lesson") ids.add(x);
  return d.challenges.filter((c) => c.noteIds.some((n) => ids.has(n)));
}

/** Number of times actions were tried. Each challenge counted once. */
export function practiceCount(d: AppData, id: string, links = activeLinks(d)): number {
  return challengesFor(d, id, links).filter((c) => c.status === "done").length;
}

export type PracticeState = "practiced" | "planned" | "none";

export function practiceState(d: AppData, id: string, links = activeLinks(d)): PracticeState {
  const cs = challengesFor(d, id, links);
  if (cs.some((c) => c.status === "done")) return "practiced";
  if (cs.some((c) => c.status === "planned")) return "planned";
  return "none";
}

/** A principle backed by fewer than 2 distinct records is still a candidate. */
export function isCandidatePrinciple(d: AppData, id: string, links = activeLinks(d)): boolean {
  return sourceRecords(d, id, links).length < 2;
}

export function lastPracticedAt(d: AppData, id: string, links = activeLinks(d)): string | undefined {
  const dates = challengesFor(d, id, links)
    .filter((c) => c.status === "done" && c.doneAt)
    .map((c) => c.doneAt!)
    .sort();
  return dates.at(-1);
}

/* ------------------------------------------------------------------ */
/* Challenge prioritisation                                             */
/* ------------------------------------------------------------------ */

const ORIGIN_PRIORITY: Record<Challenge["origin"], number> = {
  reflection: 0,
  new_lesson: 1,
  stale_lesson: 2,
  repeat: 3,
  manual: 1,
};

export function sortByPriority(list: Challenge[]): Challenge[] {
  return [...list].sort((a, b) => {
    const p = ORIGIN_PRIORITY[a.origin] - ORIGIN_PRIORITY[b.origin];
    if (p !== 0) return p;
    return b.createdAt.localeCompare(a.createdAt);
  });
}

/** Today's challenges: planned for today or overdue, plus those done today, capped by setting. */
export function todaysChallenges(d: AppData): Challenge[] {
  const today = toDateKey();
  const doneToday = d.challenges.filter(
    (c) => c.status === "done" && c.doneAt && toDateKey(new Date(c.doneAt)) === today && c.scheduledOn <= today,
  );
  const open = sortByPriority(d.challenges.filter((c) => c.status === "planned" && c.scheduledOn <= today));
  const limit = Math.max(1, d.settings.dailyChallengeLimit);
  return [...doneToday, ...open].slice(0, Math.max(limit, doneToday.length));
}

/** Lessons that have not been practised for a long time (or never). */
export function staleLessons(d: AppData, minDays = 14): Note[] {
  const today = toDateKey();
  const links = activeLinks(d);
  return d.notes
    .filter((n) => n.type === "lesson")
    .filter((n) => !d.challenges.some((c) => c.status === "planned" && c.noteIds.includes(n.id)))
    .filter((n) => {
      const last = lastPracticedAt(d, n.id, links);
      const ref = last ?? n.createdAt;
      return daysBetween(ref, today) >= minDays || !last;
    });
}
