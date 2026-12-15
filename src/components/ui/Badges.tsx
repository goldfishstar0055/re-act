import { Bot, FlaskConical, User, Package } from "lucide-react";
import type { Author, NoteType } from "@/lib/types";
import { AUTHOR_LABEL, NOTE_TYPE_LABEL } from "@/lib/types";
import { cn } from "@/lib/utils";

export const TYPE_COLOR: Record<NoteType | "theme", string> = {
  theme: "#8975AA",
  principle: "#B19A68",
  lesson: "#558D78",
  record: "#6584A8",
};

export function TypeDot({ type, className }: { type: NoteType | "theme"; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("inline-block h-2 w-2 shrink-0 rounded-full", className)}
      style={{ background: TYPE_COLOR[type] }}
    />
  );
}

export function TypeLabel({ type }: { type: NoteType | "theme" }) {
  return (
    <span className="text-[11px] tracking-[0.08em] uppercase" style={{ color: TYPE_COLOR[type] }}>
      {NOTE_TYPE_LABEL[type]} NOTE
    </span>
  );
}

const AUTHOR_ICON = { user: User, ai: Bot, demo: FlaskConical, sample: Package } as const;

export function AuthorBadge({ by, className }: { by: Author; className?: string }) {
  const Icon = AUTHOR_ICON[by];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-1.5 py-px text-[10px]",
        by === "ai" ? "border-theme/50 text-theme" : by === "demo" ? "border-principle/40 text-principle" : "border-line text-sub",
        className,
      )}
      title={by === "demo" ? "AIではなく、デモ用の簡易ルールで分類されています" : undefined}
    >
      <Icon size={10} />
      {AUTHOR_LABEL[by]}
    </span>
  );
}

export function Chip({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center rounded-md bg-white/5 px-1.5 py-0.5 text-[11px] text-sub", className)}>
      {children}
    </span>
  );
}
