"use client";

import { CalendarDays, Wand2 } from "lucide-react";
import { useStore } from "@/lib/store/store";
import * as M from "@/lib/store/mutations";
import { sortByPriority, staleLessons, todaysChallenges } from "@/lib/selectors";
import type { AppData } from "@/lib/types";
import { addDays, formatDate, toDateKey } from "@/lib/utils";
import { ChallengeCheck } from "./ChallengeCheck";

/**
 * Suggest challenges for lessons that have not been practised for a while.
 * Rule-based (no AI): re-uses a past action for that lesson when there is one.
 * Never fills up to the limit artificially.
 */
function suggestFromStale(d: AppData): [AppData, number] {
  const today = toDateKey();
  const open = d.challenges.filter((c) => c.status === "suggested" || (c.status === "planned" && c.scheduledOn >= today)).length;
  const room = Math.max(0, d.settings.dailyChallengeLimit - open);
  const lessons = staleLessons(d).slice(0, room);
  let next = d;
  for (const l of lessons) {
    const past = d.challenges.filter((c) => c.noteIds.includes(l.id)).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
    next = M.addChallenge(next, {
      noteIds: [l.id],
      action: past?.action ?? `「${l.body.replace(/。$/, "")}」を今日一度だけ試してみる。`,
      scheduledOn: today,
      status: "suggested",
      createdBy: "demo",
      origin: past ? "repeat" : "stale_lesson",
      reason: past ? "以前の実践をもう一度（定型ルール）" : "しばらく実践されていない教訓（定型ルール）",
    })[0];
  }
  return [next, lessons.length];
}

export function ChallengeView() {
  const { data, run, toast } = useStore();
  const today = toDateKey();
  const todays = todaysChallenges(data);
  const suggested = sortByPriority(data.challenges.filter((c) => c.status === "suggested"));
  const upcoming = data.challenges
    .filter((c) => c.status === "planned" && c.scheduledOn > today)
    .sort((a, b) => a.scheduledOn.localeCompare(b.scheduledOn));
  const history = data.challenges
    .filter((c) => c.status === "done")
    .sort((a, b) => (b.doneAt ?? "").localeCompare(a.doneAt ?? ""));
  const doneCount = todays.filter((c) => c.status === "done").length;
  const week = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));

  return (
    <div className="h-full overflow-y-auto pb-10">
      <div className="mx-auto grid max-w-5xl gap-8 lg:grid-cols-[1fr_320px]">
        <div className="space-y-8">
          <section>
            <div className="mb-3 flex items-end justify-between">
              <div>
                <h2 className="text-[18px] font-semibold">Today&apos;s Challenges</h2>
                <p className="text-[12px] text-sub">
                  {formatDate(today)}・{doneCount}/{todays.length} 実践・上限 {data.settings.dailyChallengeLimit}件
                </p>
              </div>
            </div>
            {todays.length === 0 ? (
              <p className="rounded-lg border border-dashed border-line p-6 text-center text-[13px] text-sub">
                今日のチャレンジはありません。記録を追加するか、下の提案から採用してください。
              </p>
            ) : (
              <ul className="space-y-2.5">
                {todays.map((c) => (
                  <li key={c.id}>
                    <ChallengeCheck challenge={c} showLesson />
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section>
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-[15px] font-medium">提案</h3>
              <button
                className="btn py-1 text-[12px]"
                onClick={() => {
                  const n = run(suggestFromStale);
                  toast(n > 0 ? `${n}件の提案を追加しました` : "今は追加できる提案がありません");
                }}
                title="しばらく実践していない教訓からチャレンジを提案します（定型ルール）"
              >
                <Wand2 size={13} /> 過去の教訓から提案
              </button>
            </div>
            {suggested.length === 0 ? (
              <p className="text-[13px] text-sub">未確認の提案はありません。</p>
            ) : (
              <ul className="space-y-2.5">
                {suggested.map((c) => (
                  <li key={c.id}>
                    <ChallengeCheck challenge={c} showLesson />
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section>
            <h3 className="mb-3 text-[15px] font-medium">予定</h3>
            {upcoming.length === 0 ? (
              <p className="text-[13px] text-sub">予定されたチャレンジはありません。</p>
            ) : (
              <ul className="space-y-2.5">
                {upcoming.map((c) => (
                  <li key={c.id}>
                    <ChallengeCheck challenge={c} showLesson />
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <aside className="space-y-8">
          <section className="rounded-xl border border-line bg-panel p-4">
            <h3 className="mb-3 flex items-center gap-1.5 text-[13px] font-medium">
              <CalendarDays size={14} /> 直近7日間
            </h3>
            <div className="grid grid-cols-7 gap-1.5 text-center">
              {week.map((d) => {
                const n = data.challenges.filter((c) => c.status === "done" && c.doneAt && toDateKey(new Date(c.doneAt)) === d).length;
                return (
                  <div key={d} className="space-y-1">
                    <div className="text-[10px] text-sub">{Number(d.slice(8))}</div>
                    <div
                      className="mx-auto flex h-7 w-7 items-center justify-center rounded-full border text-[11px]"
                      style={{
                        borderColor: n ? "#A2D4AD" : "#393939",
                        background: n ? `rgba(162,212,173,${Math.min(0.15 + n * 0.2, 0.7)})` : "transparent",
                        color: n ? "#1D1D1D" : "#999",
                      }}
                      title={`${d}：${n}件実践`}
                    >
                      {n || ""}
                    </div>
                  </div>
                );
              })}
            </div>
            <p className="mt-3 text-[11px] text-sub">月表示のカレンダーは完成版で実装予定です。</p>
          </section>

          <section>
            <h3 className="mb-3 text-[15px] font-medium">実践履歴</h3>
            {history.length === 0 ? (
              <p className="text-[13px] text-sub">まだ実践履歴はありません。</p>
            ) : (
              <ul className="space-y-3">
                {history.slice(0, 30).map((c) => (
                  <li key={c.id}>
                    <ChallengeCheck challenge={c} />
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-3 text-[11px] text-sub">実践回数は行動を試した回数です。教訓の正しさや能力を評価するものではありません。</p>
          </section>
        </aside>
      </div>
    </div>
  );
}
