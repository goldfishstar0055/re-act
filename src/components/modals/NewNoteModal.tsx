"use client";

import { AlertTriangle, ChevronDown, Loader2, Sparkles } from "lucide-react";
import { useState } from "react";
import { useStore, type AnalyzeOutcome } from "@/lib/store/store";
import * as M from "@/lib/store/mutations";
import type { RecordKind } from "@/lib/types";
import { RECORD_KIND_LABEL } from "@/lib/types";
import { cn, toDateKey } from "@/lib/utils";
import { Modal } from "../ui/Modal";
import { AuthorBadge, TypeDot } from "../ui/Badges";
import { splitTags, ThemePicker } from "../brain/NoteDetail";
import { ChallengeCheck } from "../challenge/ChallengeCheck";

type Step = "form" | "analyzing" | "result";

export function NewNoteModal({ open, onClose, defaultThemeId }: { open: boolean; onClose: () => void; defaultThemeId?: string }) {
  if (!open) return null;
  return <NewNoteInner onClose={onClose} defaultThemeId={defaultThemeId} />;
}

function NewNoteInner({ onClose, defaultThemeId }: { onClose: () => void; defaultThemeId?: string }) {
  const { data, run, analyzeRecord, aiAvailable, setSelectedNoteId, setSelectedThemeId, toast } = useStore();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [date, setDate] = useState(toDateKey());
  const [themeIds, setThemeIds] = useState<string[]>(defaultThemeId ? [defaultThemeId] : []);
  const [tags, setTags] = useState("");
  const [emotion, setEmotion] = useState("");
  const [userLesson, setUserLesson] = useState("");
  const [kind, setKind] = useState<RecordKind>("diary");
  const [more, setMore] = useState(false);
  const [step, setStep] = useState<Step>("form");
  const [recordId, setRecordId] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<AnalyzeOutcome | null>(null);

  const mode = data.settings.analysisMode;
  const useAi = mode === "ai" && data.settings.aiConsent && aiAvailable;
  const modeText =
    mode === "manual"
      ? "手動記録モード：分析は行いません"
      : useAi
        ? "保存後、AIが教訓を抽出し既存ノーツと関連づけます"
        : mode === "ai"
          ? "AIが未設定または未同意のため、デモの簡易分類を使用します"
          : "デモモード：AIではなく簡易ルールで分類します";

  const save = async () => {
    if (!body.trim()) return;
    // 1. persist the original record first — it must survive any analysis failure
    const id = run((d) =>
      M.createRecord(
        d,
        {
          title,
          body,
          recordedOn: date,
          themeIds,
          tags: splitTags(tags),
          emotion,
          userLesson,
          kind,
        },
        mode === "manual" ? "skipped" : "pending",
      ),
    );
    setRecordId(id);
    if (themeIds[0]) setSelectedThemeId(themeIds[0]);
    if (mode === "manual") {
      toast("記録を保存しました");
      setSelectedNoteId(id);
      onClose();
      return;
    }
    setStep("analyzing");
    const res = await analyzeRecord(id);
    setOutcome(res);
    setStep("result");
  };

  const finish = () => {
    if (recordId) setSelectedNoteId(recordId);
    onClose();
  };

  if (step === "analyzing") {
    return (
      <Modal open onClose={() => {}} title="分析中">
        <div className="flex flex-col items-center gap-3 py-10 text-center text-[13px] text-sub">
          <Loader2 className="animate-spin text-theme" />
          <p>記録は保存済みです。{useAi ? "AIが教訓を抽出しています…" : "簡易分類（デモ）を実行しています…"}</p>
        </div>
      </Modal>
    );
  }

  if (step === "result" && outcome) {
    const suggested = data.challenges.filter((c) => outcome.suggestedChallengeIds.includes(c.id));
    return (
      <Modal
        open
        onClose={finish}
        title="記録を保存しました"
        wide
        footer={
          <button className="btn btn-primary" onClick={finish}>
            グラフで確認
          </button>
        }
      >
        {!outcome.ok ? (
          <div className="flex gap-2 rounded-lg border border-conflict/40 p-3 text-[13px] text-conflict">
            <AlertTriangle size={16} className="mt-0.5 shrink-0" />
            <div>
              分析に失敗しました：{outcome.error}
              <br />
              <span className="text-sub">原記録は保存されています。詳細パネルから再試行できます。</span>
            </div>
          </div>
        ) : outcome.result?.outcome === "no_lesson" ? (
          <p className="text-[13px] text-sub">
            明確な教訓は抽出されませんでした。記録はそのまま保存されています。必要であれば、詳細パネルから教訓を手動で関連づけられます。
          </p>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-[12px] text-sub">
              分析結果 <AuthorBadge by={outcome.mode === "ai" ? "ai" : "demo"} />
              {outcome.mode === "demo" && <span>※ AIによる分析ではありません</span>}
            </div>
            {outcome.result?.lessons.map((l, i) => {
              const targets = l.relation.targetIds
                .map((id) => data.notes.find((n) => n.id === id))
                .filter(Boolean);
              return (
                <div key={i} className="space-y-2 rounded-lg border border-line p-3">
                  <div className="flex items-start gap-2">
                    <TypeDot type="lesson" className="mt-[7px]" />
                    <div>
                      <p className="text-[14px]">{l.text}</p>
                      <p className="text-[11px] text-sub">個別教訓{l.fromUser && "（本人が入力）"}</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-2">
                    <TypeDot type="principle" className="mt-[7px]" />
                    <div className="text-[13px]">
                      <RelationText type={l.relation.type} />
                      {targets.map((t) => (
                        <p key={t!.id} className="text-fg/85">
                          「{t!.body}」
                        </p>
                      ))}
                      {l.relation.type !== "link_existing" && l.principle.text && <p className="text-fg/85">「{l.principle.text}」</p>}
                      <p className="mt-0.5 text-[11px] text-sub">理由：{l.relation.reason}</p>
                    </div>
                  </div>
                </div>
              );
            })}
            {suggested.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-[13px] font-medium">チャレンジ候補</h4>
                <p className="text-[12px] text-sub">採用すると予定日（翌日）にToday&apos;s Challengeへ表示されます。</p>
                {suggested.map((c) => (
                  <ChallengeCheck key={c.id} challenge={c} />
                ))}
              </div>
            )}
            <p className="text-[11px] text-sub">関連づけは詳細パネルからいつでも修正・解除できます。</p>
          </div>
        )}
      </Modal>
    );
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="New note"
      wide
      footer={
        <>
          <span className="mr-auto hidden items-center gap-1.5 text-[11px] text-sub sm:flex">
            <Sparkles size={12} /> {modeText}
          </span>
          <button className="btn" onClick={onClose}>
            キャンセル
          </button>
          <button className="btn btn-primary" disabled={!body.trim()} onClick={save}>
            保存
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-[1fr_auto] gap-2">
          <input className="field" placeholder="タイトル（任意）" value={title} onChange={(e) => setTitle(e.target.value)} aria-label="タイトル" />
          <input type="date" className="field w-auto" value={date} onChange={(e) => setDate(e.target.value)} aria-label="日付" />
        </div>
        <div>
          <textarea
            className="field min-h-40 leading-7"
            autoFocus
            placeholder="今日の出来事、読んだ本、感じたこと、気づき…自由に書いてください。"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            aria-label="記録本文（必須）"
          />
          <div className="mt-1 text-right text-[11px] text-sub">{body.length} / 8000</div>
        </div>
        <div>
          <label className="label">テーマ（任意）</label>
          <div className="flex flex-wrap items-center gap-2">
            <ThemePicker value={themeIds} onChange={setThemeIds} themes={data.themes} />
            <InlineTheme onCreated={(id) => setThemeIds((v) => [...v, id])} />
          </div>
        </div>
        <div>
          <label className="label">自分で得た教訓（任意）</label>
          <input
            className="field"
            placeholder="例：苦手でも、まず話しかけてみることが大切"
            value={userLesson}
            onChange={(e) => setUserLesson(e.target.value)}
          />
        </div>

        <button className="flex items-center gap-1 text-[12px] text-sub hover:text-fg" onClick={() => setMore((m) => !m)}>
          詳細項目 <ChevronDown size={13} className={cn("transition-transform", more && "rotate-180")} />
        </button>
        {more && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label">種類</label>
              <select className="field" value={kind} onChange={(e) => setKind(e.target.value as RecordKind)}>
                {Object.entries(RECORD_KIND_LABEL).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">感情（任意）</label>
              <input className="field" placeholder="例：緊張、うれしい" value={emotion} onChange={(e) => setEmotion(e.target.value)} />
            </div>
            <div className="sm:col-span-2">
              <label className="label">タグ（カンマ区切り）</label>
              <input className="field" placeholder="英語, 部活" value={tags} onChange={(e) => setTags(e.target.value)} />
            </div>
            <p className="text-[11px] text-sub sm:col-span-2">ファイル添付は完成版で対応予定です。</p>
          </div>
        )}
        <p className="text-[11px] text-sub sm:hidden">{modeText}</p>
      </div>
    </Modal>
  );
}

function RelationText({ type }: { type: string }) {
  const map: Record<string, string> = {
    link_existing: "既存の教訓に関連づけました",
    create_new: "新しい共通教訓（候補）を作成しました",
    unrelated: "関連する既存教訓がないため、新しい共通教訓（候補）を作成しました",
    merge: "類似する共通教訓を統合し、新しい共通教訓を作成しました（統合前の教訓は保持）",
    contradict: "既存の教訓と対立する教訓として関連づけました",
  };
  return <p className="text-[11px] text-sub">{map[type] ?? type}</p>;
}

function InlineTheme({ onCreated }: { onCreated: (id: string) => void }) {
  const { run } = useStore();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  if (!open)
    return (
      <button type="button" className="text-[12px] text-sub hover:text-fg" onClick={() => setOpen(true)}>
        ＋ 新しいテーマ
      </button>
    );
  const submit = () => {
    if (!name.trim()) return;
    const id = run((d) => M.createTheme(d, name));
    onCreated(id);
    setName("");
    setOpen(false);
  };
  return (
    <span className="flex items-center gap-1.5">
      <input
        className="field h-8 w-36 py-1"
        autoFocus
        placeholder="テーマ名"
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.nativeEvent.isComposing) {
            e.preventDefault();
            submit();
          }
          if (e.key === "Escape") setOpen(false);
        }}
      />
      <button type="button" className="btn py-1 text-[12px]" onClick={submit}>
        追加
      </button>
    </span>
  );
}
