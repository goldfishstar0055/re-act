"use client";

import { Pencil, Plus } from "lucide-react";
import { BottomSheet } from "../ui/BottomSheet";
import { useEffect, useMemo } from "react";
import { useStore } from "@/lib/store/store";
import { computeOrbit, themeNodeId } from "@/lib/orbit-layout";
import { activeLinks, practiceCount, sourceRecords, todaysChallenges } from "@/lib/selectors";
import { cn } from "@/lib/utils";
import { OrbitGraph } from "./OrbitGraph";
import { NoteDetail } from "./NoteDetail";
import { TypeDot } from "../ui/Badges";
import { ChallengeCheck } from "../challenge/ChallengeCheck";

export function BrainView() {
  const { data, selectedThemeId, setSelectedThemeId, selectedNoteId, setSelectedNoteId, setModal } = useStore();
  const themes = data.themes;
  const themeId = themes.some((t) => t.id === selectedThemeId) ? selectedThemeId! : (themes[0]?.id ?? null);
  const theme = themes.find((t) => t.id === themeId);

  // deep link: /?note=<id>
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("note");
    if (!id) return;
    const n = data.notes.find((x) => x.id === id);
    if (n) {
      if (n.themeIds[0]) setSelectedThemeId(n.themeIds[0]);
      setSelectedNoteId(id);
    }
    window.history.replaceState(null, "", "/");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const graph = useMemo(() => (themeId ? computeOrbit(data, themeId) : null), [data, themeId]);

  const selectedInGraph = selectedNoteId && graph?.nodes.some((n) => n.id === selectedNoteId) ? selectedNoteId : null;
  const selectedNote = selectedNoteId ? data.notes.find((n) => n.id === selectedNoteId) : undefined;

  if (!theme || !graph) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 text-center">
        <p className="text-sub">まずはテーマを作成しましょう。テーマは知識の大分類です（例：人間関係、英語学習）。</p>
        <button className="btn btn-primary" onClick={() => setModal({ kind: "theme" })}>
          <Plus size={15} /> テーマを作成
        </button>
      </div>
    );
  }

  const onSelect = (id: string | null) => {
    if (!id || id === themeNodeId(theme.id)) setSelectedNoteId(null);
    else setSelectedNoteId(id);
  };

  const isEmpty = graph.nodes.length <= 1;

  return (
    <div className="flex h-full flex-col gap-3 pb-3 lg:flex-row lg:gap-5">
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="flex items-center gap-2 overflow-x-auto pb-1 text-[13px] [scrollbar-width:none]">
          <span className="shrink-0 text-sub">THEMES /</span>
          {themes.map((t) => (
            <button
              key={t.id}
              onClick={() => {
                setSelectedThemeId(t.id);
                setSelectedNoteId(null);
              }}
              className={cn(
                "shrink-0 rounded-full px-2.5 py-1 transition-colors",
                t.id === theme.id ? "bg-theme/25 text-fg" : "text-sub hover:text-fg",
              )}
              aria-pressed={t.id === theme.id}
            >
              {t.name}
            </button>
          ))}
          <button className="icon-btn h-7 w-7 shrink-0" onClick={() => setModal({ kind: "theme" })} aria-label="テーマを作成" title="テーマを作成">
            <Plus size={15} />
          </button>
        </div>

        <div className="relative min-h-[420px] flex-1">
          <OrbitGraph graph={graph} layoutKey={theme.id} selectedId={selectedInGraph} onSelect={onSelect} />
          {isEmpty && (
            <div className="pointer-events-none absolute inset-x-0 bottom-16 flex justify-center">
              <div className="pointer-events-auto rounded-lg border border-line bg-panel/90 px-4 py-3 text-center text-[13px] text-sub">
                このテーマにはまだノーツがありません。
                <button className="ml-2 text-theme hover:underline" onClick={() => setModal({ kind: "newNote", themeId: theme.id })}>
                  記録を追加
                </button>
              </div>
            </div>
          )}
          <Legend />
        </div>
      </div>

      {/* Desktop side panel */}
      <aside className="hidden w-[380px] shrink-0 overflow-y-auto rounded-xl border border-line bg-panel p-5 lg:block">
        {selectedNote ? (
          <NoteDetail key={selectedNote.id} noteId={selectedNote.id} onNavigate={(id) => setSelectedNoteId(id)} />
        ) : (
          <ThemeOverview themeId={theme.id} />
        )}
      </aside>

      {/* Mobile: bottom sheet when a note is selected, summary card otherwise */}
      <div className="lg:hidden">
        {!selectedNote && (
          <div className="rounded-xl border border-line bg-panel p-4">
            <ThemeOverview themeId={theme.id} compact />
          </div>
        )}
      </div>
      {selectedNote && (
        <BottomSheet onClose={() => setSelectedNoteId(null)}>
          <NoteDetail key={selectedNote.id} noteId={selectedNote.id} onNavigate={(id) => setSelectedNoteId(id)} />
        </BottomSheet>
      )}
    </div>
  );
}

function ThemeOverview({ themeId, compact }: { themeId: string; compact?: boolean }) {
  const { data, setSelectedNoteId, setModal } = useStore();
  const theme = data.themes.find((t) => t.id === themeId)!;
  const graph = useMemo(() => computeOrbit(data, themeId), [data, themeId]);
  const links = useMemo(() => activeLinks(data), [data]);
  const principles = graph.nodes.filter((n) => n.type === "principle");
  const ids = new Set(graph.nodes.map((n) => n.id));
  const today = todaysChallenges(data).filter((c) => c.noteIds.some((id) => ids.has(id)));
  const counts = {
    principle: principles.length,
    lesson: graph.nodes.filter((n) => n.type === "lesson").length,
    record: graph.nodes.filter((n) => n.type === "record").length,
  };

  return (
    <div className="space-y-5">
      <div>
        <div className="flex items-center justify-between">
          <span className="text-[11px] tracking-[0.08em] text-theme uppercase">Theme</span>
          <button className="icon-btn h-7 w-7" onClick={() => setModal({ kind: "theme", themeId })} aria-label="テーマを編集">
            <Pencil size={13} />
          </button>
        </div>
        <h3 className="mt-1 text-[19px] font-semibold">{theme.name}</h3>
        <p className="mt-1 text-[13px] text-sub">
          共通教訓 {counts.principle}　個別教訓 {counts.lesson}　記録 {counts.record}
        </p>
      </div>

      {!compact && principles.length > 0 && (
        <section className="border-t border-line pt-4">
          <h4 className="mb-2.5 text-[13px] font-medium">Principles</h4>
          <ul className="space-y-2">
            {principles.map((p) => (
              <li key={p.id}>
                <button className="flex w-full items-start gap-2 text-left text-[13px] hover:text-fg" onClick={() => setSelectedNoteId(p.id)}>
                  <TypeDot type="principle" className="mt-[6px]" />
                  <span className="flex-1 text-fg/85">{p.fullText}</span>
                  <span className="shrink-0 text-[11px] text-sub">
                    記録{sourceRecords(data, p.id, links).length}・実践{practiceCount(data, p.id, links)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className={cn(!compact && "border-t border-line pt-4")}>
        <h4 className="mb-2.5 text-[13px] font-medium">Today&apos;s challenge</h4>
        {today.length === 0 ? (
          <p className="text-[13px] text-sub">このテーマの今日のチャレンジはありません。</p>
        ) : (
          <ul className="space-y-2.5">
            {today.map((c) => (
              <li key={c.id}>
                <ChallengeCheck challenge={c} compact />
              </li>
            ))}
          </ul>
        )}
      </section>
      {compact && <p className="text-[12px] text-sub">ノーツをタップすると詳細が表示されます。</p>}
    </div>
  );
}

function Legend() {
  const items: [Parameters<typeof TypeDot>[0]["type"], string][] = [
    ["theme", "テーマ"],
    ["principle", "共通教訓"],
    ["lesson", "個別教訓"],
    ["record", "記録"],
  ];
  return (
    <div className="pointer-events-none absolute bottom-2 left-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-sub">
      {items.map(([t, l]) => (
        <span key={t} className="flex items-center gap-1">
          <TypeDot type={t} /> {l}
        </span>
      ))}
      <span className="flex items-center gap-1">
        <span className="inline-block h-2.5 w-2.5 rounded-full border-2 border-done" /> 実践済み
      </span>
      <span className="flex items-center gap-1">
        <span className="inline-block h-2.5 w-2.5 rounded-full border border-dashed border-sub" /> 実践予定
      </span>
      <span className="flex items-center gap-1">
        <span className="inline-block w-4 border-t border-dashed border-conflict" /> 対立
      </span>
    </div>
  );
}
