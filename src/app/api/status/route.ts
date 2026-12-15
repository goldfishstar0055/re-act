import { connection } from "next/server";
import { isAiConfigured } from "@/lib/server/openai";

/** Tells the client whether a real AI provider is configured (never exposes the key). */
export async function GET() {
  // evaluate per request so runtime environment variables are respected
  await connection();
  return Response.json({ aiAvailable: isAiConfigured() });
}
