import type { Metadata } from "next";
import { ChallengeView } from "@/components/challenge/ChallengeView";

export const metadata: Metadata = { title: "Challenge — RE:ACT" };

export default function Page() {
  return <ChallengeView />;
}
