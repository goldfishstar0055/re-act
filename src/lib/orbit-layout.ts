import type { AppData, LinkType, Note, NoteType } from "./types";
import {
  activeLinks,
  childrenOf,
  isCandidatePrinciple,
  mergedFrom,
  mergedInto,
  practiceCount,
  practiceState,
  sourceRecords,
  type PracticeState,
} from "./selectors";

export interface OrbitNode {
  id: string;
  type: NoteType | "theme";
  label: string;
  fullText: string;
  x: number;
  y: number;
  size: number;
  practice: PracticeState;
  practiceCount: number;
  recordCount: number;
  candidate: boolean;
}

export interface OrbitEdge {
  id: string;
  source: string;
  target: string;
  type: LinkType | "theme";
}

export interface OrbitGraph {
  nodes: OrbitNode[];
  edges: OrbitEdge[];
  radii: [number, number, number];
}

export const themeNodeId = (themeId: string) => `theme:${themeId}`;

const SIZE = {
  theme: 104,
  principle: { base: 54, k: 7, max: 84 },
  lesson: { base: 34, k: 4, max: 52 },
  record: 22,
};

function sizeFor(type: NoteType, recordCount: number): number {
  if (type === "record") return SIZE.record;
  const s = SIZE[type];
  return Math.min(s.max, s.base + s.k * Math.sqrt(recordCount));
}

/**
 * Computes a deterministic concentric ("satellite orbit") layout for one theme:
 *   centre: theme, ring1: principles, ring2: lessons, ring3: records.
 * Each principle owns an angular sector proportional to the number of leaves below it,
 * children are laid out inside their parent's sector so nodes never overlap.
 * Nodes with several parents are placed under the first one and linked to all.
 */
export function computeOrbit(d: AppData, themeId: string): OrbitGraph {
  const links = activeLinks(d);
  const notes = new Map(d.notes.map((n) => [n.id, n]));
  const inTheme = (n: Note | undefined) => !!n && n.themeIds.includes(themeId);

  // 1. principles (merged principles are represented by their unified parent)
  const principles = d.notes.filter((n) => n.type === "principle" && !mergedInto(d, n.id, links));
  const childLessons = (pid: string): string[] => {
    const ids = [pid, ...mergedFrom(d, pid, links)];
    const out = new Set<string>();
    for (const id of ids) for (const c of childrenOf(d, id, links)) if (notes.get(c)?.type === "lesson") out.add(c);
    return [...out];
  };
  const childRecords = (lid: string) => childrenOf(d, lid, links).filter((c) => notes.get(c)?.type === "record");

  const principleIn = (p: Note) => {
    if (inTheme(p)) return true;
    return childLessons(p.id).some((l) => inTheme(notes.get(l)) || childRecords(l).some((r) => inTheme(notes.get(r))));
  };
  const P = principles.filter(principleIn).sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  const placed = new Set<string>();
  type Sector = { id: string; children: Sector[]; weight: number };

  const lessonSector = (lid: string): Sector => {
    placed.add(lid);
    const recs = childRecords(lid).filter((r) => !placed.has(r));
    recs.forEach((r) => placed.add(r));
    const children = recs.map((r) => ({ id: r, children: [], weight: 1 }));
    return { id: lid, children, weight: Math.max(1, children.length) };
  };

  const top: Sector[] = [];
  for (const p of P) {
    placed.add(p.id);
    const lessons = childLessons(p.id).filter((l) => !placed.has(l));
    const children = lessons.map(lessonSector);
    top.push({ id: p.id, children, weight: Math.max(1, children.reduce((s, c) => s + c.weight, 0)) });
  }
  // orphan lessons of this theme
  for (const n of d.notes) {
    if (n.type === "lesson" && inTheme(n) && !placed.has(n.id)) {
      const s = lessonSector(n.id);
      top.push({ id: `__slot_${n.id}`, children: [s], weight: s.weight });
    }
  }
  // orphan records of this theme
  for (const n of d.notes) {
    if (n.type === "record" && inTheme(n) && !placed.has(n.id)) {
      placed.add(n.id);
      top.push({
        id: `__slot_${n.id}`,
        children: [{ id: `__slot2_${n.id}`, children: [{ id: n.id, children: [], weight: 1 }], weight: 1 }],
        weight: 1,
      });
    }
  }

  const W = Math.max(1, top.reduce((s, t) => s + t.weight, 0));
  const unit = (2 * Math.PI) / W;
  const r3 = Math.max(320, (44 * W) / (2 * Math.PI));
  const r2 = Math.max(220, r3 * 0.68);
  const r1 = Math.max(115, r3 * 0.36);
  const radii: [number, number, number] = [r1, r2, r3];

  const angle = new Map<string, number>();
  let cursor = -Math.PI / 2 - (top[0] ? (top[0].weight * unit) / 2 : 0);
  for (const t of top) {
    const span = t.weight * unit;
    angle.set(t.id, cursor + span / 2);
    let c2 = cursor;
    for (const l of t.children) {
      const s2 = l.weight * unit;
      angle.set(l.id, c2 + s2 / 2);
      let c3 = c2;
      for (const r of l.children) {
        angle.set(r.id, c3 + unit / 2);
        c3 += unit;
      }
      c2 += s2;
    }
    cursor += span;
  }

  const ringOf: Record<NoteType, number> = { principle: r1, lesson: r2, record: r3 };
  const nodes: OrbitNode[] = [];
  const theme = d.themes.find((t) => t.id === themeId);
  nodes.push({
    id: themeNodeId(themeId),
    type: "theme",
    label: theme?.name ?? "",
    fullText: theme?.name ?? "",
    x: 0,
    y: 0,
    size: SIZE.theme,
    practice: "none",
    practiceCount: 0,
    recordCount: 0,
    candidate: false,
  });

  for (const [id, a] of angle) {
    const n = notes.get(id);
    if (!n) continue;
    const r = ringOf[n.type];
    const recordCount = sourceRecords(d, id, links).length;
    nodes.push({
      id,
      type: n.type,
      label: n.title || n.body,
      fullText: n.body,
      x: Math.cos(a) * r,
      y: Math.sin(a) * r,
      size: sizeFor(n.type, recordCount),
      practice: n.type === "record" ? "none" : practiceState(d, id, links),
      practiceCount: practiceCount(d, id, links),
      recordCount,
      candidate: n.type === "principle" && isCandidatePrinciple(d, id, links),
    });
  }

  const visible = new Set(nodes.map((n) => n.id));
  const edges: OrbitEdge[] = [];
  for (const p of P) edges.push({ id: `te_${p.id}`, source: themeNodeId(themeId), target: p.id, type: "theme" });
  // remap merged principles to their unified parent for drawing
  const repr = (id: string) => mergedInto(d, id, links) ?? id;
  const seen = new Set<string>();
  for (const l of links) {
    if (l.type === "merged_into") continue;
    const s = repr(l.sourceId);
    const t = repr(l.targetId);
    if (s === t || !visible.has(s) || !visible.has(t)) continue;
    const key = [s, t, l.type].join("|");
    if (seen.has(key)) continue;
    seen.add(key);
    edges.push({ id: l.id, source: s, target: t, type: l.type });
  }

  return { nodes, edges, radii };
}
