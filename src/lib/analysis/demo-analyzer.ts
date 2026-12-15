import type { AnalysisInput, AnalysisResult } from "./schema";
import { similarity, truncate } from "../utils";

/**
 * DEMO MODE classifier.
 * A tiny rule-based heuristic so the app can be tried without any API key.
 * It is NOT an AI: it only picks sentences that look like lessons and
 * compares character bigrams with existing lessons. All output it produces
 * is stored with createdBy = "demo" and labelled as such in the UI.
 */

const LESSON_CUE =
  /(大切|大事|重要|学んだ|学び|気づいた|気付いた|分かった|わかった|べき|ようにしたい|ようにする|ことが必要|コツ|次は|次から|心がけ)/;

function sentences(text: string): string[] {
  return text
    .split(/(?<=[。！？!?])|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 3);
}

function cleanLesson(s: string): string {
  let t = s.trim();
  t = t.replace(/^(だから|なので|つまり|そして|でも|今回|今日は?)、?/, "");
  t = t.replace(/(だ|である)?と(思った|思う|感じた|気づいた|気付いた|分かった|わかった|学んだ)[。！!]*$/, "");
  t = t.replace(/(ことが|のが)?(大切|大事|重要)(だ|です)?[。！!]*$/, "ことが大切");
  t = t.replace(/[。！!]+$/, "");
  return t + "。";
}

export function runDemoAnalysis(input: AnalysisInput): AnalysisResult {
  const { record, candidates } = input;
  const sents = sentences(record.body);
  const lessonTexts: { text: string; fromUser: boolean; evidence: string }[] = [];

  if (record.userLesson?.trim()) {
    lessonTexts.push({ text: record.userLesson.trim(), fromUser: true, evidence: "本人が入力した教訓" });
  } else {
    const cue = sents.filter((s) => LESSON_CUE.test(s)).slice(0, 1);
    for (const s of cue) lessonTexts.push({ text: cleanLesson(s), fromUser: false, evidence: s });
  }

  const extracted = {
    events: sents.slice(0, 1),
    statedEmotions: record.emotion?.trim() ? [record.emotion.trim()] : [],
    insights: lessonTexts.map((l) => l.evidence).filter((e) => e !== "本人が入力した教訓"),
  };

  if (lessonTexts.length === 0) return { outcome: "no_lesson", extracted, lessons: [] };

  const lessons = lessonTexts.map((l) => {
    const scored = candidates
      .map((c) => ({ c, s: similarity(l.text, c.text) }))
      .sort((a, b) => b.s - a.s);
    const bestP = scored.find((x) => x.c.type === "principle");
    const bestL = scored.find((x) => x.c.type === "lesson");
    let relation: AnalysisResult["lessons"][number]["relation"];
    if (bestP && bestP.s >= 0.22) {
      relation = {
        type: "link_existing",
        targetIds: [bestP.c.id],
        reason: `文字列の類似度 ${bestP.s.toFixed(2)} による簡易判定（デモ）`,
      };
    } else if (bestL && bestL.s >= 0.28) {
      relation = {
        type: "link_existing",
        targetIds: [bestL.c.id],
        reason: `既存の個別教訓との文字列の類似度 ${bestL.s.toFixed(2)} による簡易判定（デモ）`,
      };
    } else {
      relation = { type: "create_new", targetIds: [], reason: "類似する既存教訓が見つからなかったため新規作成（デモ）" };
    }
    return {
      title: truncate(l.text.replace(/。$/, ""), 16),
      text: l.text,
      fromUser: l.fromUser,
      evidence: l.evidence,
      // demo cannot abstract: re-uses the lesson text and says so via createdBy = demo
      principle: { title: truncate(l.text.replace(/。$/, ""), 16), text: l.text },
      relation,
      challenges: [
        {
          action: `明日、「${truncate(l.text.replace(/。$/, ""), 30)}」を一度だけ意識して行動してみる。`,
          reason: "最新の記録から得た教訓のため（デモの定型文）",
        },
      ],
    };
  });

  return { outcome: "lessons", extracted, lessons };
}
