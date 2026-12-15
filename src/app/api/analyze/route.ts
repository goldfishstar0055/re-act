import { AnalysisInputSchema } from "@/lib/analysis/schema";
import { AiError, analyzeWithOpenAI, isAiConfigured } from "@/lib/server/openai";
import { rateLimit } from "@/lib/server/rate-limit";

/**
 * POST /api/analyze
 * Receives one record + a short list of candidate lessons and returns a
 * schema-validated analysis. Record text is never logged.
 */
export async function POST(request: Request) {
  if (!isAiConfigured()) {
    return Response.json({ error: "AIが設定されていません（OPENAI_API_KEY 未設定）" }, { status: 503 });
  }

  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const limit = rateLimit(`analyze:${ip}`, Number(process.env.AI_RATE_LIMIT_PER_MINUTE || 10), 60_000);
  if (!limit.ok) {
    return Response.json(
      { error: `リクエストが多すぎます。${limit.retryAfter}秒後に再試行してください。` },
      { status: 429, headers: { "retry-after": String(limit.retryAfter) } },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "不正なリクエストです" }, { status: 400 });
  }
  const input = AnalysisInputSchema.safeParse(body);
  if (!input.success) return Response.json({ error: "入力の形式が正しくありません" }, { status: 400 });

  try {
    const result = await analyzeWithOpenAI(input.data);
    return Response.json({ result });
  } catch (e) {
    const err = e instanceof AiError ? e : new AiError("分析中にエラーが発生しました");
    // log only the error class/message, never the user's text
    console.error("[analyze] failed:", err.message);
    return Response.json({ error: err.message }, { status: err.status });
  }
}
