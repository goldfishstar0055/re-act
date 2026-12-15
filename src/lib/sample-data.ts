import type { AppData, Challenge, Link, Note, NoteVersion, Reflection, Theme } from "./types";
import { addDays, toDateKey } from "./utils";

/**
 * Fictional sample data shown on first launch.
 * Every entity carries isSample: true so it can be hidden / removed
 * without touching the user's own data.
 */
export function buildSampleData(): Omit<AppData, "settings" | "version"> {
  const today = toDateKey();
  const ts = (daysAgo: number) => new Date(Date.now() - daysAgo * 86400000).toISOString();

  const themes: Theme[] = [
    { id: "s_t_rel", name: "人間関係", createdAt: ts(40), isSample: true },
    { id: "s_t_grow", name: "挑戦・成長", createdAt: ts(40), isSample: true },
    { id: "s_t_create", name: "創作活動", createdAt: ts(40), isSample: true },
  ];

  const n = (
    id: string,
    type: Note["type"],
    title: string,
    body: string,
    themeIds: string[],
    daysAgo: number,
    extra: Partial<Note> = {},
  ): Note => ({
    id,
    type,
    title,
    body,
    themeIds,
    tags: [],
    createdBy: "sample",
    createdAt: ts(daysAgo),
    updatedAt: ts(daysAgo),
    isSample: true,
    ...extra,
  });

  const notes: Note[] = [
    // Principles
    n("s_p1", "principle", "相手を理解してから伝える", "相手への理解を深めてから、自分の意見を伝える。", ["s_t_rel"], 30),
    n("s_p2", "principle", "不完全でも試す", "不完全な状態でも、小さく行動を起こす。", ["s_t_grow", "s_t_create"], 28),
    n("s_p3", "principle", "他者から学ぶ", "他者の視点を取り入れることで改善点を発見できる。", ["s_t_grow", "s_t_create", "s_t_rel"], 25),
    // Lessons
    n("s_l1", "lesson", "相手に質問する", "会話では自分の話ばかりせず、相手に質問する。", ["s_t_rel"], 30),
    n("s_l2", "lesson", "まず話しかける", "英語が苦手でも、まず話しかけてみる。", ["s_t_grow"], 28),
    n("s_l3", "lesson", "未完成でも意見を聞く", "作品が未完成でも、友人に意見を聞く。", ["s_t_create", "s_t_grow"], 25),
    n("s_l4", "lesson", "フィードバックを一つずつ反映する", "もらった意見はメモして、一つずつ反映する。", ["s_t_create"], 25),
    n("s_l5", "lesson", "要約して確認する", "相手の話を要約して確認してから返事をする。", ["s_t_rel"], 20),
    // Records
    n(
      "s_r1",
      "record",
      "グループワークの振り返り",
      "授業のグループワークで、自分のアイデアばかり話してしまった。後半に一人ずつ意見を聞いてみたら、自分では思いつかなかった案が出てきた。会話では自分の話ばかりせず、相手に質問することが大切だと思った。",
      ["s_t_rel"],
      30,
      { kind: "reflection", recordedOn: addDays(today, -30), emotion: "少し反省", analysis: { status: "done", mode: "demo" } },
    ),
    n(
      "s_r2",
      "record",
      "海外研修の振り返り",
      "海外研修で、英語に自信がなくて最初の数日は誰とも話せなかった。思い切ってホストファミリーに簡単な英語で話しかけたら、ゆっくり聞いてくれて会話が続いた。苦手でも、まず話しかけてみることが大事だと気づいた。",
      ["s_t_grow"],
      28,
      { kind: "reflection", recordedOn: addDays(today, -28), emotion: "緊張・うれしい", analysis: { status: "done", mode: "demo" } },
    ),
    n(
      "s_r3",
      "record",
      "ゲーム制作の記録",
      "完成してから見せようと思っていたゲームを、途中の段階で友人に遊んでもらった。操作が分かりにくいという指摘をもらい、早めに直せた。もらった意見はメモして、一つずつ反映していく。",
      ["s_t_create"],
      25,
      { kind: "event", recordedOn: addDays(today, -25), analysis: { status: "done", mode: "demo" } },
    ),
    n(
      "s_r4",
      "record",
      "人間関係に関する読書記録",
      "コミュニケーションの本を読んだ。相手の話を要約して確認してから返事をすると、誤解が減るという内容が印象に残った。質問によって相手の考えを引き出すことも大切だと書かれていた。",
      ["s_t_rel"],
      20,
      { kind: "reading", recordedOn: addDays(today, -20), analysis: { status: "done", mode: "demo" } },
    ),
  ];

  const l = (id: string, s: string, t: string, type: Link["type"] = "derived", reason?: string): Link => ({
    id,
    sourceId: s,
    targetId: t,
    type,
    reason,
    createdBy: "sample",
    createdAt: ts(20),
    status: "active",
    isSample: true,
  });

  const links: Link[] = [
    l("s_k1", "s_l1", "s_p1"),
    l("s_k2", "s_l5", "s_p1"),
    l("s_k3", "s_l2", "s_p2"),
    l("s_k4", "s_l3", "s_p2"),
    l("s_k5", "s_l3", "s_p3", "derived", "未完成の段階で他者の意見を取り入れている"),
    l("s_k6", "s_l4", "s_p3"),
    l("s_k7", "s_r1", "s_l1"),
    l("s_k8", "s_r4", "s_l1"),
    l("s_k9", "s_r4", "s_l5"),
    l("s_k10", "s_r2", "s_l2"),
    l("s_k11", "s_r3", "s_l3"),
    l("s_k12", "s_r3", "s_l4"),
  ];

  const versions: NoteVersion[] = notes
    .filter((x) => x.type !== "record")
    .map((x) => ({
      id: `s_v_${x.id}`,
      noteId: x.id,
      body: x.body,
      title: x.title,
      changedBy: "sample",
      reason: "created",
      at: x.createdAt,
    }));

  const c = (
    id: string,
    noteIds: string[],
    action: string,
    scheduledOn: string,
    status: Challenge["status"],
    origin: Challenge["origin"],
    doneAt?: string,
  ): Challenge => ({
    id,
    noteIds,
    action,
    scheduledOn,
    status,
    origin,
    doneAt,
    createdAt: ts(5),
    createdBy: "sample",
    isSample: true,
  });

  const challenges: Challenge[] = [
    c("s_c1", ["s_l1"], "会話中に相手へ一つ質問してみる。", addDays(today, -2), "done", "new_lesson", ts(2)),
    c("s_c0", ["s_l2"], "授業で一度、英語で質問してみる。", addDays(today, -6), "done", "new_lesson", ts(6)),
    c("s_c2", ["s_l2"], "自分から英語で話しかけてみる。", today, "planned", "repeat"),
    c("s_c3", ["s_l3"], "制作途中の作品を一人に見せる。", today, "planned", "new_lesson"),
  ];

  const reflections: Reflection[] = [
    {
      id: "s_rf1",
      challengeId: "s_c1",
      text: "昼休みに友人の部活の話を質問したら、思ったより話が広がった。",
      createdAt: ts(2),
      isSample: true,
    },
  ];

  return { themes, notes, links, versions, challenges, reflections };
}
