"use client";

import { useStore } from "@/lib/store/store";
import type { AnalysisMode } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Modal } from "../ui/Modal";

const MODES: { id: AnalysisMode; title: string; desc: string }[] = [
  { id: "manual", title: "手動記録", desc: "AIを使わず、記録と教訓を自分で整理します。外部へのデータ送信はありません。" },
  { id: "demo", title: "デモ", desc: "AIの代わりに簡易ルール（文の手がかり・文字の類似度）で分類します。外部への送信はありません。" },
  { id: "ai", title: "AI", desc: "記録の本文・本人が書いた教訓・感情・タグと、関連しそうな既存教訓の文面を外部AI（OpenAI API）へ送信して分析します。" },
];

export function SettingsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { data, raw, setSettings, aiAvailable, restoreSamples, removeSamples, resetAll, toast } = useStore();
  const s = data.settings;
  const hasSample = raw.notes.some((n) => n.isSample);

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(raw, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `re-act-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <Modal open={open} onClose={onClose} title="設定" wide>
      <div className="space-y-7">
        <section>
          <h3 className="label">分析モード</h3>
          <div className="grid gap-2 sm:grid-cols-3">
            {MODES.map((m) => (
              <button
                key={m.id}
                onClick={() => setSettings({ analysisMode: m.id })}
                aria-pressed={s.analysisMode === m.id}
                className={cn(
                  "rounded-lg border p-3 text-left transition-colors",
                  s.analysisMode === m.id ? "border-theme bg-theme/10" : "border-line hover:border-sub",
                )}
              >
                <div className="text-[14px] font-medium">{m.title}</div>
                <div className="mt-1 text-[12px] leading-relaxed text-sub">{m.desc}</div>
              </button>
            ))}
          </div>

          {s.analysisMode === "ai" && (
            <div className="mt-3 space-y-3 rounded-lg border border-line p-3 text-[13px]">
              <p>
                サーバー側のAI設定：
                {aiAvailable === null ? "確認中…" : aiAvailable ? <span className="text-lesson">利用可能</span> : <span className="text-conflict">未設定（OPENAI_API_KEY がありません）</span>}
              </p>
              <div className="space-y-1 text-[12px] leading-relaxed text-sub">
                <p>送信されるデータ：記録の本文・タイトル・本人が書いた教訓・感情・タグ・テーマ名、関連候補として選ばれた既存教訓の文面（最大24件）。</p>
                <p>送信されないデータ：他の記録の本文、チャレンジ、振り返り、添付ファイル。APIキーはサーバーにのみ保存され、ブラウザには送られません。</p>
                <p>外部AI提供者のデータ取り扱い（学習への利用・保存期間など）は提供者の規約に従います。利用前に確認してください。</p>
              </div>
              <label className="flex items-center gap-2">
                <input type="checkbox" className="accent-[#8975AA]" checked={s.aiConsent} onChange={(e) => setSettings({ aiConsent: e.target.checked })} />
                上記を理解し、外部AIへの送信に同意します
              </label>
              {!s.aiConsent && <p className="text-[12px] text-principle">同意がない間は、デモの簡易分類が使われます。</p>}
            </div>
          )}
        </section>

        <section>
          <h3 className="label">1日のチャレンジ件数</h3>
          <div className="flex items-center gap-3">
            <input
              type="range"
              min={1}
              max={10}
              value={s.dailyChallengeLimit}
              onChange={(e) => setSettings({ dailyChallengeLimit: Number(e.target.value) })}
              className="flex-1 accent-[#8975AA]"
              aria-label="1日のチャレンジ件数"
            />
            <span className="w-10 text-right text-[14px]">{s.dailyChallengeLimit}件</span>
          </div>
        </section>

        <section>
          <h3 className="label">サンプルデータ</h3>
          <p className="mb-2 text-[12px] text-sub">架空のサンプルデータです。あなたの記録とは区別して保存されています。</p>
          <div className="flex flex-wrap gap-2">
            {hasSample && (
              <label className="flex items-center gap-2 text-[13px]">
                <input type="checkbox" className="accent-[#8975AA]" checked={s.showSample} onChange={(e) => setSettings({ showSample: e.target.checked })} />
                表示する
              </label>
            )}
            {hasSample ? (
              <button
                className="btn"
                onClick={() => {
                  if (confirm("サンプルデータを削除しますか？（あなたの記録は残ります）")) {
                    removeSamples();
                    toast("サンプルデータを削除しました");
                  }
                }}
              >
                サンプルを削除
              </button>
            ) : (
              <button className="btn" onClick={restoreSamples}>
                サンプルを復元
              </button>
            )}
          </div>
        </section>

        <section>
          <h3 className="label">データ</h3>
          <p className="mb-2 text-[12px] text-sub">
            現在のデータはこのブラウザ（localStorage）に保存されています。クラウド同期（Supabase）は今後対応予定です。
          </p>
          <div className="flex flex-wrap gap-2">
            <button className="btn" onClick={exportJson}>
              JSONでエクスポート
            </button>
            <button
              className="btn btn-danger"
              onClick={() => {
                if (confirm("すべてのデータを削除して初期状態に戻しますか？この操作は取り消せません。")) {
                  resetAll();
                  toast("初期化しました");
                  onClose();
                }
              }}
            >
              すべて初期化
            </button>
          </div>
        </section>
      </div>
    </Modal>
  );
}
