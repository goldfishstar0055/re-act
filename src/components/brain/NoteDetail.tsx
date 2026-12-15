"use client";

import {
  AlertTriangle,
  Check,
  ChevronDown,
  History,
  Link2,
  Loader2,
  MoreHorizontal,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import { useStore } from "@/lib/store/store";
import * as M from "@/lib/store/mutations";
import {
  activeLinks,
  challengesFor,
  isCandidatePrinciple,
  mergedFrom,
  mergedInto,
  practiceCount,
  sourceRecords,
} from "@/lib/selectors";
import type { LinkType, Note } from "@/lib/types";
import { NOTE_TYPE_LABEL_JA, RECORD_KIND_LABEL } from "@/lib/types";
import { addDays, cn, formatDate, toDateKey } from "@/lib/utils";
import { AuthorBadge, Chip, TypeDot, TypeLabel } from "../ui/Badges";
import { ChallengeCheck } from "../challenge/ChallengeCheck";

const LINK_LABEL: Record<LinkType, string> = {
  derived: "階層",
  related: "関連",
  contradicts: "対立",
  merged_into: "統合",
};

export function NoteDetail({ noteId, onNavigate }: { noteId: string; onNavigate: (id: string | null) => void }) {
  const store = useStore();
  const { data, update, run, toast, analyzeRecord } = store;
  const note = data.notes.find((n) => n.id === noteId);
  const [editing, setEditing] = useState(false);
  const [menu, setMenu] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  const links = useMemo(() => activeLinks(data), [data]);
  if (!note) return <p className="text-sm text-sub">ノーツが見つかりません。</p>;

  const recCount = sourceRecords(data, note.id, links).length;
  const pCount = practiceCount(data, note.id, links);
  const challenges = challengesFor(data, note.id, links).filter((c) => c.status !== "rejected");
  const related = links
    .filter((l) => l.sourceId === note.id || l.targetId === note.id)
    .filter((l) => l.type !== "merged_into")
    .map((l) => ({ link: l, other: data.notes.find((n) => n.id === (l.sourceId === note.id ? l.targetId : l.sourceId))! }))
    .filter((x) => x.other)
    .sort((a, b) => order(a.other) - order(b.other));
  const merged = note.type === "principle" ? mergedFrom(data, note.id, links) : [];
  const mergedTo = note.type === "principle" ? mergedInto(data, note.id, links) : undefined;
  const versions = data.versions.filter((v) => v.noteId === note.id).sort((a, b) => b.at.localeCompare(a.at));
  const themes = data.themes.filter((t) => note.themeIds.includes(t.id));

  const onDelete = () => {
    const msg =
      note.type === "record"
        ? "この記録を削除しますか？\nこの記録だけから生成された教訓・チャレンジ候補も削除されます。"
        : "このノーツを削除しますか？関連づけも解除されます。";
    if (!confirm(msg)) return;
    update((d) => M.deleteNote(d, note.id));
    onNavigate(null);
    toast("削除しました");
  };

  return (
    <div className="anim-in space-y-5">
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <TypeLabel type={note.type} />
          <AuthorBadge by={note.createdBy} />
          {note.type === "principle" && isCandidatePrinciple(data, note.id, links) && (
            <Chip className="text-principle" >候補（事例 {recCount} 件）</Chip>
          )}
        </div>
        <div className="relative">
          <button className="icon-btn -mt-1" onClick={() => setMenu((m) => !m)} aria-label="メニュー">
            <MoreHorizontal size={17} />
          </button>
          {menu && (
            <div className="anim-in absolute right-0 z-10 mt-1 w-36 overflow-hidden rounded-lg border border-line bg-panel-2 shadow-xl" onMouseLeave={() => setMenu(false)}>
              <button className="flex w-full items-center gap-2 px-3 py-2 text-left text-[13px] hover:bg-white/5" onClick={() => { setEditing(true); setMenu(false); }}>
                <Pencil size={13} /> 編集
              </button>
              <button className="flex w-full items-center gap-2 px-3 py-2 text-left text-[13px] text-conflict hover:bg-white/5" onClick={onDelete}>
                <Trash2 size={13} /> 削除
              </button>
            </div>
          )}
        </div>
      </div>

      {editing ? (
        <EditNote note={note} onDone={() => setEditing(false)} />
      ) : (
        <div>
          <h3 className="text-[19px] leading-snug font-semibold">{note.type === "record" ? note.title : note.body}</h3>
          {note.type !== "record" && note.title && note.title !== note.body && (
            <p className="mt-1 text-[12px] text-sub">ラベル：{note.title}</p>
          )}
          <p className="mt-2 text-[13px] text-sub">
            関連記録 {recCount}件
            {note.type !== "record" && <>　実践 {pCount}回</>}
            {note.recordedOn && <>　{formatDate(note.recordedOn)}</>}
          </p>
          {themes.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1">
              {themes.map((t) => (
                <Chip key={t.id}>
                  <TypeDot type="theme" className="mr-1" />
                  {t.name}
                </Chip>
              ))}
              {note.tags.map((t) => (
                <Chip key={t}>#{t}</Chip>
              ))}
            </div>
          )}
          {mergedTo && (
            <p className="mt-3 rounded-md border border-line px-3 py-2 text-[12px] text-sub">
              この教訓は
              <button className="mx-1 text-principle underline-offset-2 hover:underline" onClick={() => onNavigate(mergedTo)}>
                新しい共通教訓
              </button>
              に統合されています（元の教訓は保持されています）。
            </p>
          )}
        </div>
      )}

      {note.type === "record" && !editing && <RecordBody note={note} onRetry={() => analyzeRecord(note.id)} />}

      {merged.length > 0 && (
        <Section title="統合前の教訓">
          <ul className="space-y-1.5">
            {merged.map((id) => {
              const m = data.notes.find((n) => n.id === id);
              return (
                m && (
                  <li key={id}>
                    <button className="text-left text-[13px] text-sub hover:text-fg" onClick={() => onNavigate(id)}>
                      ・{m.body}
                    </button>
                  </li>
                )
              );
            })}
          </ul>
        </Section>
      )}

      <Section title="Related notes">
        {related.length === 0 && <p className="text-[13px] text-sub">関連づけはまだありません。</p>}
        <ul className="space-y-1">
          {related.map(({ link, other }) => (
            <li key={link.id} className="group flex items-start gap-2">
              <TypeDot type={other.type} className="mt-[7px]" />
              <button
                className={cn("flex-1 text-left text-[13px] leading-relaxed hover:text-fg", link.type === "contradicts" ? "text-conflict" : "text-fg/85")}
                onClick={() => onNavigate(other.id)}
                title={link.reason}
              >
                {other.type === "record" ? other.title : other.body}
                <span className="ml-1.5 text-[11px] text-sub">
                  {NOTE_TYPE_LABEL_JA[other.type]}・{LINK_LABEL[link.type]}
                  {link.createdBy !== "user" && link.createdBy !== "sample" && <>・{link.createdBy === "ai" ? "AI" : "デモ"}</>}
                </span>
              </button>
              <button
                className="icon-btn h-6 w-6 opacity-60 group-hover:opacity-100"
                aria-label="関連づけを解除"
                title="関連づけを解除（AIが自動で再作成することはありません）"
                onClick={() => {
                  update((d) => M.removeLink(d, link.id));
                  toast("関連づけを解除しました");
                }}
              >
                <X size={13} />
              </button>
            </li>
          ))}
        </ul>
        <AddLink note={note} />
      </Section>

      {note.type !== "record" && (
        <Section title="Challenges">
          {challenges.length === 0 && <p className="text-[13px] text-sub">この教訓に関連するチャレンジはまだありません。</p>}
          <ul className="space-y-2">
            {challenges
              .sort((a, b) => b.scheduledOn.localeCompare(a.scheduledOn))
              .slice(0, 6)
              .map((c) => (
                <li key={c.id}>
                  <ChallengeCheck challenge={c} compact />
                </li>
              ))}
          </ul>
          <AddChallenge
            onAdd={(action, date) =>
              run((d) =>
                M.addChallenge(d, {
                  noteIds: [note.id],
                  action,
                  scheduledOn: date,
                  status: "planned",
                  createdBy: "user",
                  origin: "manual",
                }),
              )
            }
          />
        </Section>
      )}

      {note.type !== "record" && versions.length > 0 && (
        <div>
          <button className="flex items-center gap-1.5 text-[12px] text-sub hover:text-fg" onClick={() => setShowHistory((s) => !s)}>
            <History size={13} /> 変更履歴（{versions.length}）
            <ChevronDown size={13} className={cn("transition-transform", showHistory && "rotate-180")} />
          </button>
          {showHistory && (
            <ol className="mt-2 space-y-2 border-l border-line pl-3">
              {versions.map((v) => (
                <li key={v.id} className="text-[12px]">
                  <div className="text-sub">
                    {formatDate(v.at)}・{{ created: "作成", edited: "編集", merged: "統合により生成", generated: "生成" }[v.reason]}・
                    {{ user: "本人", ai: "AI", demo: "デモ", sample: "サンプル" }[v.changedBy]}
                  </div>
                  <div className="text-fg/80">{v.body}</div>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
    </div>
  );
}

function order(n: Note) {
  return { principle: 0, lesson: 1, record: 2 }[n.type];
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-t border-line pt-4">
      <h4 className="mb-2.5 text-[13px] font-medium text-fg/90">{title}</h4>
      {children}
    </section>
  );
}

function RecordBody({ note, onRetry }: { note: Note; onRetry: () => void }) {
  const a = note.analysis;
  return (
    <div className="space-y-3">
      <div className="text-[11px] text-sub">
        {note.kind && RECORD_KIND_LABEL[note.kind]}
        {note.emotion && <>　感情（本人記入）：{note.emotion}</>}
      </div>
      <p className="text-[14px] leading-7 whitespace-pre-wrap text-fg/90">{note.body}</p>
      {note.userLesson && (
        <p className="rounded-md bg-white/[0.03] px-3 py-2 text-[13px]">
          <span className="text-sub">自分で得た教訓：</span>
          {note.userLesson}
        </p>
      )}
      {a?.status === "pending" && (
        <p className="flex items-center gap-2 text-[12px] text-sub">
          <Loader2 size={13} className="animate-spin" /> 分析中…
        </p>
      )}
      {a?.status === "failed" && (
        <div className="flex items-center justify-between gap-2 rounded-md border border-conflict/40 px-3 py-2 text-[12px] text-conflict">
          <span className="flex items-center gap-1.5">
            <AlertTriangle size={13} /> 分析に失敗しました（記録は保存済み）{a.error && `：${a.error}`}
          </span>
          <button className="btn py-1 text-[12px]" onClick={onRetry}>
            <RefreshCw size={12} /> 再試行
          </button>
        </div>
      )}
      {a?.status === "no_lesson" && (
        <p className="text-[12px] text-sub">明確な教訓は抽出されませんでした。記録としてそのまま保存されています。</p>
      )}
      {(a?.status === "skipped" || a?.status === "none") && (
        <button className="btn py-1 text-[12px]" onClick={onRetry}>
          <RefreshCw size={12} /> この記録を分析する
        </button>
      )}
      {a?.extracted && (a.extracted.events.length > 0 || a.extracted.insights.length > 0) && (
        <div className="rounded-md border border-line px-3 py-2 text-[12px] text-sub">
          <div className="mb-1 flex items-center gap-1.5">
            抽出結果 <AuthorBadge by={a.mode === "ai" ? "ai" : "demo"} />
          </div>
          {a.extracted.events.length > 0 && <div>出来事：{a.extracted.events.join(" / ")}</div>}
          {a.extracted.statedEmotions.length > 0 && <div>明記された感情：{a.extracted.statedEmotions.join(" / ")}</div>}
          {a.extracted.insights.length > 0 && <div>気づき：{a.extracted.insights.join(" / ")}</div>}
        </div>
      )}
    </div>
  );
}

function EditNote({ note, onDone }: { note: Note; onDone: () => void }) {
  const { data, update, toast } = useStore();
  const [title, setTitle] = useState(note.title);
  const [body, setBody] = useState(note.body);
  const [themeIds, setThemeIds] = useState(note.themeIds);
  const [tags, setTags] = useState(note.tags.join(", "));
  return (
    <div className="space-y-3">
      <div>
        <label className="label">{note.type === "record" ? "タイトル" : "短いラベル"}</label>
        <input className="field" value={title} onChange={(e) => setTitle(e.target.value)} />
      </div>
      <div>
        <label className="label">{note.type === "record" ? "本文" : "教訓"}</label>
        <textarea className="field min-h-28" value={body} onChange={(e) => setBody(e.target.value)} />
      </div>
      <div>
        <label className="label">テーマ</label>
        <ThemePicker value={themeIds} onChange={setThemeIds} themes={data.themes} />
      </div>
      <div>
        <label className="label">タグ（カンマ区切り）</label>
        <input className="field" value={tags} onChange={(e) => setTags(e.target.value)} />
      </div>
      <div className="flex justify-end gap-2">
        <button className="btn" onClick={onDone}>
          キャンセル
        </button>
        <button
          className="btn btn-primary"
          disabled={!body.trim()}
          onClick={() => {
            update((d) =>
              M.updateNote(d, note.id, {
                title: title.trim(),
                body: body.trim(),
                themeIds,
                tags: splitTags(tags),
              }),
            );
            toast("保存しました");
            onDone();
          }}
        >
          <Check size={14} /> 保存
        </button>
      </div>
    </div>
  );
}

export function splitTags(s: string): string[] {
  return [...new Set(s.split(/[,、\s#]+/).map((t) => t.trim()).filter(Boolean))].slice(0, 20);
}

export function ThemePicker({
  value,
  onChange,
  themes,
}: {
  value: string[];
  onChange: (v: string[]) => void;
  themes: { id: string; name: string }[];
}) {
  if (themes.length === 0) return <p className="text-[12px] text-sub">テーマがまだありません。</p>;
  return (
    <div className="flex flex-wrap gap-1.5">
      {themes.map((t) => {
        const on = value.includes(t.id);
        return (
          <button
            type="button"
            key={t.id}
            aria-pressed={on}
            onClick={() => onChange(on ? value.filter((x) => x !== t.id) : [...value, t.id])}
            className={cn(
              "flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12px] transition-colors",
              on ? "border-theme bg-theme/20 text-fg" : "border-line text-sub hover:text-fg",
            )}
          >
            {on && <Check size={11} />}
            {t.name}
          </button>
        );
      })}
    </div>
  );
}

function AddLink({ note }: { note: Note }) {
  const { data, update, toast } = useStore();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [type, setType] = useState<LinkType>("derived");
  const options = data.notes
    .filter((n) => n.id !== note.id)
    .filter((n) => !q || (n.title + n.body).toLowerCase().includes(q.toLowerCase()))
    .slice(0, 8);

  if (!open)
    return (
      <button className="mt-2 flex items-center gap-1.5 text-[12px] text-sub hover:text-fg" onClick={() => setOpen(true)}>
        <Link2 size={13} /> 関連づけを追加
      </button>
    );

  return (
    <div className="mt-3 space-y-2 rounded-lg border border-line p-3">
      <div className="flex gap-2">
        <input className="field" autoFocus placeholder="ノーツを検索" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="field w-auto" value={type} onChange={(e) => setType(e.target.value as LinkType)} aria-label="関係の種類">
          <option value="derived">階層（具体→抽象）</option>
          <option value="related">関連</option>
          <option value="contradicts">対立</option>
        </select>
      </div>
      <ul className="max-h-48 overflow-y-auto">
        {options.map((o) => (
          <li key={o.id}>
            <button
              className="flex w-full items-start gap-2 rounded px-2 py-1.5 text-left text-[13px] hover:bg-white/5"
              onClick={() => {
                // hierarchy always goes from concrete to abstract
                const rank = { record: 0, lesson: 1, principle: 2 };
                let [s, t] = [note.id, o.id];
                if (type === "derived" && rank[note.type] > rank[o.type]) [s, t] = [o.id, note.id];
                if (type === "derived" && rank[note.type] === rank[o.type]) {
                  toast("同じ種類のノーツ同士は「関連」または「対立」で結んでください", "error");
                  return;
                }
                update((d) => M.addLink(d, s, t, type, "user", "本人が追加"));
                toast("関連づけを追加しました");
                setOpen(false);
                setQ("");
              }}
            >
              <TypeDot type={o.type} className="mt-[7px]" />
              <span className="flex-1">{o.type === "record" ? o.title : o.body}</span>
            </button>
          </li>
        ))}
      </ul>
      <div className="flex justify-end">
        <button className="btn py-1 text-[12px]" onClick={() => setOpen(false)}>
          閉じる
        </button>
      </div>
    </div>
  );
}

function AddChallenge({ onAdd }: { onAdd: (action: string, date: string) => void }) {
  const [open, setOpen] = useState(false);
  const [action, setAction] = useState("");
  const [date, setDate] = useState(addDays(toDateKey(), 1));
  if (!open)
    return (
      <button className="mt-2 flex items-center gap-1.5 text-[12px] text-sub hover:text-fg" onClick={() => setOpen(true)}>
        <Plus size={13} /> チャレンジを追加
      </button>
    );
  return (
    <form
      className="mt-3 space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (!action.trim()) return;
        onAdd(action.trim(), date);
        setAction("");
        setOpen(false);
      }}
    >
      <input className="field" autoFocus placeholder="具体的な行動（例：明日の昼休みに一人に質問する）" value={action} onChange={(e) => setAction(e.target.value)} />
      <div className="flex gap-2">
        <input type="date" className="field w-auto" value={date} onChange={(e) => setDate(e.target.value)} aria-label="実践予定日" />
        <button className="btn btn-primary" type="submit" disabled={!action.trim()}>
          追加
        </button>
        <button className="btn" type="button" onClick={() => setOpen(false)}>
          キャンセル
        </button>
      </div>
    </form>
  );
}
