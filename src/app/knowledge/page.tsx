import type { Metadata } from "next";
import { KnowledgeView } from "@/components/knowledge/KnowledgeView";

export const metadata: Metadata = { title: "Knowledge — RE:ACT" };

export default function Page() {
  return <KnowledgeView />;
}
