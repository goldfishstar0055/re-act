import { z } from "zod";

/** What the client sends to /api/analyze. Only the minimum needed. */
export const AnalysisInputSchema = z.object({
  record: z.object({
    title: z.string().max(200).optional(),
    body: z.string().min(1).max(8000),
    userLesson: z.string().max(1000).optional(),
    emotion: z.string().max(200).optional(),
    tags: z.array(z.string().max(50)).max(20).default([]),
    themeName: z.string().max(100).optional(),
  }),
  candidates: z
    .array(
      z.object({
        id: z.string().max(64),
        type: z.enum(["principle", "lesson"]),
        text: z.string().max(500),
      }),
    )
    .max(40)
    .default([]),
});
export type AnalysisInput = z.infer<typeof AnalysisInputSchema>;

export const RELATION_TYPES = ["link_existing", "create_new", "merge", "contradict", "unrelated"] as const;
export type RelationType = (typeof RELATION_TYPES)[number];

export const AnalysisResultSchema = z.object({
  outcome: z.enum(["lessons", "no_lesson"]),
  extracted: z.object({
    events: z.array(z.string()).max(10),
    statedEmotions: z.array(z.string()).max(10),
    insights: z.array(z.string()).max(10),
  }),
  lessons: z
    .array(
      z.object({
        title: z.string().max(40),
        text: z.string().min(1).max(300),
        fromUser: z.boolean(),
        evidence: z.string().max(400),
        principle: z.object({ title: z.string().max(40), text: z.string().max(300) }),
        relation: z.object({
          type: z.enum(RELATION_TYPES),
          targetIds: z.array(z.string()).max(5),
          reason: z.string().max(400),
        }),
        challenges: z.array(z.object({ action: z.string().min(1).max(200), reason: z.string().max(300) })).max(3),
      }),
    )
    .max(3),
});
export type AnalysisResult = z.infer<typeof AnalysisResultSchema>;

/** JSON Schema used for OpenAI structured outputs (strict mode). Keep in sync with zod above. */
export const ANALYSIS_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["outcome", "extracted", "lessons"],
  properties: {
    outcome: { type: "string", enum: ["lessons", "no_lesson"] },
    extracted: {
      type: "object",
      additionalProperties: false,
      required: ["events", "statedEmotions", "insights"],
      properties: {
        events: { type: "array", items: { type: "string" } },
        statedEmotions: { type: "array", items: { type: "string" } },
        insights: { type: "array", items: { type: "string" } },
      },
    },
    lessons: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["title", "text", "fromUser", "evidence", "principle", "relation", "challenges"],
        properties: {
          title: { type: "string" },
          text: { type: "string" },
          fromUser: { type: "boolean" },
          evidence: { type: "string" },
          principle: {
            type: "object",
            additionalProperties: false,
            required: ["title", "text"],
            properties: { title: { type: "string" }, text: { type: "string" } },
          },
          relation: {
            type: "object",
            additionalProperties: false,
            required: ["type", "targetIds", "reason"],
            properties: {
              type: { type: "string", enum: [...RELATION_TYPES] },
              targetIds: { type: "array", items: { type: "string" } },
              reason: { type: "string" },
            },
          },
          challenges: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["action", "reason"],
              properties: { action: { type: "string" }, reason: { type: "string" } },
            },
          },
        },
      },
    },
  },
} as const;

/**
 * Server-side sanity check: never trust ids / relations coming back from the model.
 * Unknown ids are dropped; relations that lose all their targets degrade to create_new.
 */
export function sanitizeResult(result: AnalysisResult, input: AnalysisInput): AnalysisResult {
  const cand = new Map(input.candidates.map((c) => [c.id, c]));
  const lessons = result.lessons
    .map((l) => {
      const targetIds = [...new Set(l.relation.targetIds)].filter((id) => cand.has(id));
      let type = l.relation.type;
      if ((type === "link_existing" || type === "contradict") && targetIds.length === 0) type = "create_new";
      if (type === "merge") {
        const principleTargets = targetIds.filter((id) => cand.get(id)?.type === "principle");
        if (principleTargets.length === 0) type = "create_new";
        return {
          ...l,
          relation: { ...l.relation, type, targetIds: type === "merge" ? principleTargets : [] },
        };
      }
      if (type === "create_new" || type === "unrelated") return { ...l, relation: { ...l.relation, type, targetIds: [] } };
      return { ...l, relation: { ...l.relation, type, targetIds } };
    })
    .map((l) => ({
      ...l,
      text: l.text.trim(),
      principle: { title: l.principle.title.trim(), text: l.principle.text.trim() },
      challenges: l.challenges.filter((c) => c.action.trim().length > 0).slice(0, 3),
    }))
    .filter((l) => l.text.length > 0);
  return {
    ...result,
    outcome: lessons.length === 0 ? "no_lesson" : result.outcome,
    lessons,
  };
}
