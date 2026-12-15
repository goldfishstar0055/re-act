"use client";

import { BottomSheet } from "../ui/BottomSheet";
import { useMemo, useState } from "react";
import { useStore } from "@/lib/store/store";
import { activeLinks, isCandidatePrinciple, mergedInto, practiceCount, sourceRecords } from "@/lib/selectors";
import type { NoteType } from "@/lib/types";
import { cn, formatDate } from "@/lib/utils";
import { AuthorBadge, Chip, TypeDot } from "../ui/Badges";
import { NoteDetail } from "../brain/NoteDetail";

const TABS: { type: NoteType; label: string }[] = [
  { type: "principle", label: "共通教訓" },
  { type: "lesson", label: "個別教訓" },
  { type: "record", label: "原記録" },
];

export function KnowledgeView() {
  const { data, selectedNoteId, setSelectedNoteId } = useStore();
  const [tab, setTab] = useState<NoteType>("principle");
  const [themeId, setThemeId] = useState<string>("");
  const [tag, setTag] = useState<string>("");
  const [q, setQ] = useState("");
  const links = useMemo(() => activeLinks(data), [data]);
  const allTags = useMemo(() => [...new Set(data.notes.flatMap((n) => n.tags))].sort(), [data.notes]);

  const list = data.notes
    .filter((n) => n.type === tab)
    .filter((n) => !themeId || n.themeIds.includes(themeId))
    .filter((n) => !tag || n.tags.includes(tag))
    .filter((n) => !q || (n.title + n.body).toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => (b.recordedOn ?? b.createdAt).localeCompare(a.recordedOn ?? a.createdAt));

  const selected = selectedNoteId ? data.notes.find((n) => n.id === selectedNoteId) : undefined;

  return (
    <div className="flex h-full gap-5 pb-3">
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="flex flex-wrap items-center gap-2 pb-3">
          <div className="flex rounded-lg border border-line p-0.5" role="tablist">
            {TABS.map((t) => (
              <button
                key={t.type}
                role="tab"
                aria-selected={tab === t.type}
                onClick={() => setTab(t.type)}
                className={cn(
                  "flex items-center gap-1.5 rounded-md px-3 py-1 text-[13px] transition-colors",
                  tab === t.type ? "bg-white/10 text-fg" : "text-sub hover:text-fg",
                )}
              >
                <TypeDot type={t.type} />
                {t.label}
                <span className="text-[11px] text-sub">{data.notes.filter((n) => n.type === t.type).length}</span>
              </button>
            ))}
          </div>
          <select className="field w-auto py-1.5" value={themeId} onChange={(e) => setThemeId(e.target.value)} aria-label="テーマで絞り込み">
            <option value="">すべてのテーマ</option>
            {data.themes.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
          {allTags.length > 0 && (
            <select className="field w-auto py-1.5" value={tag} onChange={(e) => setTag(e.target.value)} aria-label="タグで絞り込み">
              <option value="">すべてのタグ</option>
              {allTags.map((t) => (
                <option key={t} value={t}>
                  #{t}
                </option>
              ))}
            </select>
          )}
          <input className="field w-full py-1.5 sm:w-48" placeholder="絞り込み" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>

        <ul className="min-h-0 flex-1 divide-y divide-line overflow-y-auto rounded-xl border border-line">
          {list.length === 0 && <li className="p-8 text-center text-[13px] text-sub">該当するノーツはありません。</li>}
          {list.map((n) => {
            const recs = sourceRecords(data, n.id, links).length;
            const pc = practiceCount(data, n.id, links);
            const merged = n.type === "principle" && mergedInto(data, n.id, links);
            return (
              <li key={n.id}>
                <button
                  onClick={() => setSelectedNoteId(n.id)}
                  className={cn("flex w-full flex-col gap-1.5 px-4 py-3 text-left transition-colors hover:bg-white/[0.03]", selectedNoteId === n.id && "bg-white/[0.05]")}
                >
                  <div className="flex items-start gap-2.5">
                    <TypeDot type={n.type} className="mt-[7px]" />
                    <div className="min-w-0 flex-1">
                      <p className={cn("text-[14px] leading-relaxed", merged && "text-sub")}>{n.type === "record" ? n.title : n.body}</p>
                      {n.type === "record" && <p className="mt-0.5 line-clamp-2 text-[12px] text-sub">{n.body}</p>}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 pl-[18px] text-[11px] text-sub">
                    {n.type !== "record" && (
                      <span>
                        記録 {recs}件・実践 {pc}回
                      </span>
                    )}
                    {n.recordedOn && <span>{formatDate(n.recordedOn)}</span>}
                    <AuthorBadge by={n.createdBy} />
                    {n.type === "principle" && !merged && isCandidatePrinciple(data, n.id, links) && <Chip className="text-principle">候補</Chip>}
                    {merged && <Chip>統合済み</Chip>}
                    {n.analysis?.status === "failed" && <Chip className="text-conflict">分析失敗</Chip>}
                    {data.themes
                      .filter((t) => n.themeIds.includes(t.id))
                      .map((t) => (
                        <Chip key={t.id}>{t.name}</Chip>
                      ))}
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      <aside className="hidden w-[400px] shrink-0 overflow-y-auto rounded-xl border border-line bg-panel p-5 lg:block">
        {selected ? (
          <NoteDetail key={selected.id} noteId={selected.id} onNavigate={setSelectedNoteId} />
        ) : (
          <p className="text-[13px] text-sub">ノーツを選択すると、関連する記録・変更履歴・実践回数を確認・編集できます。</p>
        )}
      </aside>

      {selected && (
        <BottomSheet onClose={() => setSelectedNoteId(null)}>
          <NoteDetail key={selected.id} noteId={selected.id} onNavigate={setSelectedNoteId} />
        </BottomSheet>
      )}
    </div>
  );
}
