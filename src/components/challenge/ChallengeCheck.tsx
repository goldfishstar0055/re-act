"use client";

import { Check, MessageSquare, Repeat, ThumbsDown, ThumbsUp, Pencil } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useStore } from "@/lib/store/store";
import * as M from "@/lib/store/mutations";
import type { Challenge } from "@/lib/types";
import { addDays, cn, formatDate, toDateKey } from "@/lib/utils";
import { AuthorBadge, TypeDot } from "../ui/Badges";

export function ChallengeCheck({
  challenge: c,
  compact,
  showLesson,
}: {
  challenge: Challenge;
  compact?: boolean;
  showLesson?: boolean;
}) {
  const { data, update, toast, setSelectedNoteId } = useStore();
  const [reflecting, setReflecting] = useState(false);
  const [text, setText] = useState("");
  const [asRecord, setAsRecord] = useState(true);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(c.action);
  const [date, setDate] = useState(c.scheduledOn);
  const done = c.status === "done";
  const lessons = c.noteIds.map((id) => data.notes.find((n) => n.id === id)).filter(Boolean);
  const reflections = data.reflections.filter((r) => r.challengeId === c.id);
  const today = toDateKey();

  const toggle = () => {
    update((d) => M.toggleChallenge(d, c.id));
    if (!done) {
      setReflecting(!compact);
      toast("実践を記録しました");
    }
  };

  if (c.status === "suggested") {
    return (
      <div className="rounded-lg border border-dashed border-line px-3 py-2.5">
        {editing ? (
          <div className="space-y-2">
            <input className="field" value={draft} onChange={(e) => setDraft(e.target.value)} aria-label="行動内容" />
            <input type="date" className="field w-auto" value={date} onChange={(e) => setDate(e.target.value)} aria-label="実践予定日" />
          </div>
        ) : (
          <p className="text-[14px]">{c.action}</p>
        )}
        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-sub">
          <span>提案</span>
          <AuthorBadge by={c.createdBy} />
          <span>予定 {formatDate(c.scheduledOn)}</span>
          {c.reason && <span>・{c.reason}</span>}
        </div>
        {showLesson && <LessonRefs lessons={lessons as NonNullable<(typeof lessons)[number]>[]} onOpen={setSelectedNoteId} />}
        <div className="mt-2 flex gap-1.5">
          <button
            className="btn py-1 text-[12px]"
            onClick={() => {
              update((d) => M.updateChallenge(d, c.id, { status: "planned", action: draft.trim() || c.action, scheduledOn: date }));
              toast("チャレンジに採用しました");
            }}
          >
            <ThumbsUp size={12} /> 採用
          </button>
          {!editing && (
            <button className="btn py-1 text-[12px]" onClick={() => setEditing(true)}>
              <Pencil size={12} /> 編集
            </button>
          )}
          <button className="btn btn-ghost py-1 text-[12px] text-sub" onClick={() => update((d) => M.updateChallenge(d, c.id, { status: "rejected" }))}>
            <ThumbsDown size={12} /> 見送る
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={cn(!compact && "rounded-lg border border-line bg-panel px-3 py-3")}>
      <div className="flex items-start gap-3">
        <button
          role="checkbox"
          aria-checked={done}
          aria-label={done ? "実践済みを解除" : "実践済みにする"}
          onClick={toggle}
          className={cn(
            "mt-px flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full border transition-colors",
            done ? "border-done bg-done text-bg" : "border-sub/70 hover:border-done",
          )}
        >
          {done && <Check size={13} strokeWidth={3} />}
        </button>
        <div className="min-w-0 flex-1">
          <p className={cn("text-[14px] leading-snug", done && "text-sub line-through decoration-sub/50")}>{c.action}</p>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-sub">
            <span className={cn(!done && c.scheduledOn < today && "text-principle")}>
              {done ? `実践 ${formatDate(c.doneAt)}` : `予定 ${formatDate(c.scheduledOn)}${c.scheduledOn < today ? "（期限超過）" : ""}`}
            </span>
            {c.createdBy !== "user" && c.createdBy !== "sample" && <AuthorBadge by={c.createdBy} />}
            {reflections.length > 0 && (
              <span className="flex items-center gap-1">
                <MessageSquare size={11} /> {reflections.length}
              </span>
            )}
          </div>
          {showLesson && <LessonRefs lessons={lessons as NonNullable<(typeof lessons)[number]>[]} onOpen={setSelectedNoteId} />}
          {!compact && reflections.length > 0 && (
            <ul className="mt-2 space-y-1">
              {reflections.map((r) => (
                <li key={r.id} className="border-l-2 border-done/40 pl-2 text-[12px] text-fg/75">
                  {r.text}
                </li>
              ))}
            </ul>
          )}
          {!compact && done && !reflecting && (
            <div className="mt-2 flex gap-3">
              <button className="flex items-center gap-1 text-[12px] text-sub hover:text-fg" onClick={() => setReflecting(true)}>
                <MessageSquare size={12} /> 振り返りを書く
              </button>
              <button
                className="flex items-center gap-1 text-[12px] text-sub hover:text-fg"
                onClick={() => {
                  update((d) =>
                    M.addChallenge(d, {
                      noteIds: c.noteIds,
                      action: c.action,
                      scheduledOn: addDays(today, 7),
                      status: "planned",
                      createdBy: "user",
                      origin: "repeat",
                    })[0],
                  );
                  toast("1週間後に再実践を予定しました");
                }}
              >
                <Repeat size={12} /> もう一度実践する
              </button>
            </div>
          )}
          {reflecting && (
            <form
              className="anim-in mt-2 space-y-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (!text.trim()) return;
                update((d) => M.addReflection(d, c.id, text, asRecord));
                setText("");
                setReflecting(false);
                toast(asRecord ? "振り返りを記録として保存しました" : "振り返りを保存しました");
              }}
            >
              <textarea
                className="field min-h-20"
                autoFocus
                placeholder="やってみてどうだった？（任意）"
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="flex items-center gap-1.5 text-[12px] text-sub">
                  <input type="checkbox" checked={asRecord} onChange={(e) => setAsRecord(e.target.checked)} className="accent-[#8975AA]" />
                  記録ノーツとしても保存（グラフに追加）
                </label>
                <div className="flex gap-2">
                  <button type="button" className="btn py-1 text-[12px]" onClick={() => setReflecting(false)}>
                    あとで
                  </button>
                  <button type="submit" className="btn btn-primary py-1 text-[12px]" disabled={!text.trim()}>
                    保存
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

function LessonRefs({
  lessons,
  onOpen,
}: {
  lessons: { id: string; type: "principle" | "lesson" | "record"; body: string }[];
  onOpen: (id: string) => void;
}) {
  if (lessons.length === 0) return null;
  return (
    <div className="mt-1.5 space-y-0.5">
      {lessons.map((l) => (
        <Link
          key={l.id}
          href={`/?note=${l.id}`}
          onClick={() => onOpen(l.id)}
          className="flex items-center gap-1.5 text-[12px] text-sub hover:text-fg"
        >
          <TypeDot type={l.type} /> {l.body}
        </Link>
      ))}
    </div>
  );
}
