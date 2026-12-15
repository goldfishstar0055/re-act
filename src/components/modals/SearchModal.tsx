"use client";

import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { useStore } from "@/lib/store/store";
import { NOTE_TYPE_LABEL_JA } from "@/lib/types";
import { Modal } from "../ui/Modal";
import { TypeDot } from "../ui/Badges";

export function SearchModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  if (!open) return null;
  return <Inner onClose={onClose} />;
}

function Inner({ onClose }: { onClose: () => void }) {
  const { data, setSelectedNoteId, setSelectedThemeId } = useStore();
  const router = useRouter();
  const [q, setQ] = useState("");
  const results = useMemo(() => {
    const k = q.trim().toLowerCase();
    if (!k) return [];
    const themeHits = data.themes
      .filter((t) => t.name.toLowerCase().includes(k))
      .map((t) => ({ kind: "theme" as const, id: t.id, text: t.name, sub: "テーマ" }));
    const noteHits = data.notes
      .filter((n) => [n.title, n.body, n.tags.join(" "), n.userLesson ?? ""].join(" ").toLowerCase().includes(k))
      .slice(0, 30)
      .map((n) => ({
        kind: n.type,
        id: n.id,
        text: n.type === "record" ? n.title : n.body,
        sub: NOTE_TYPE_LABEL_JA[n.type],
      }));
    return [...themeHits, ...noteHits];
  }, [q, data]);

  const open = (r: (typeof results)[number]) => {
    if (r.kind === "theme") {
      setSelectedThemeId(r.id);
      setSelectedNoteId(null);
    } else {
      const n = data.notes.find((x) => x.id === r.id);
      if (n?.themeIds[0]) setSelectedThemeId(n.themeIds[0]);
      setSelectedNoteId(r.id);
    }
    router.push("/");
    onClose();
  };

  return (
    <Modal open onClose={onClose} title="検索">
      <div className="relative">
        <Search size={15} className="absolute top-1/2 left-3 -translate-y-1/2 text-sub" />
        <input
          className="field pl-9"
          autoFocus
          placeholder="記録・教訓・テーマ・タグを検索"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing && results[0]) open(results[0]);
          }}
        />
      </div>
      <ul className="mt-3 max-h-[50dvh] overflow-y-auto">
        {q && results.length === 0 && <li className="py-6 text-center text-[13px] text-sub">見つかりませんでした</li>}
        {results.map((r) => (
          <li key={`${r.kind}-${r.id}`}>
            <button className="flex w-full items-start gap-2.5 rounded-md px-2 py-2 text-left hover:bg-white/5" onClick={() => open(r)}>
              <TypeDot type={r.kind} className="mt-[7px]" />
              <span className="flex-1 text-[14px]">{r.text}</span>
              <span className="shrink-0 text-[11px] text-sub">{r.sub}</span>
            </button>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
