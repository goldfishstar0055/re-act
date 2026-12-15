"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Plus, Search, Settings } from "lucide-react";
import { useEffect } from "react";
import { useStore } from "@/lib/store/store";
import { cn } from "@/lib/utils";
import { Logo } from "./ui/Logo";
import { NewNoteModal } from "./modals/NewNoteModal";
import { ThemeModal } from "./modals/ThemeModal";
import { SettingsModal } from "./modals/SettingsModal";
import { SearchModal } from "./modals/SearchModal";

const TABS = [
  { href: "/", label: "Brain" },
  { href: "/knowledge", label: "Knowledge" },
  { href: "/challenge", label: "Challenge" },
];

function ModeBadge() {
  const { data, aiAvailable } = useStore();
  const s = data.settings;
  const ai = s.analysisMode === "ai" && s.aiConsent && aiAvailable;
  const label = s.analysisMode === "manual" ? "MANUAL" : ai ? "AI" : "DEMO";
  return (
    <span
      className={cn(
        "rounded border px-1.5 py-px text-[10px] tracking-wider",
        ai ? "border-theme/60 text-theme" : "border-line text-sub",
      )}
      title={
        label === "DEMO"
          ? "デモモード：分類はAIではなく簡易ルールで行われ、データはこのブラウザ内に保存されます"
          : label === "MANUAL"
            ? "手動記録モード：AI分析を行いません"
            : "AIモード：記録の分析に外部AIを使用します"
      }
    >
      {label}
    </span>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { modal, setModal, toasts, hydrated, selectedThemeId } = useStore();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setModal({ kind: "search" });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setModal]);

  return (
    <div className="mx-auto flex h-dvh w-full max-w-[1600px] flex-col px-4 sm:px-6">
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-line">
        <div className="flex items-center gap-2.5">
          <Link href="/" className="flex items-center gap-2" aria-label="RE:ACT ホーム">
            <Logo />
            <span className="text-[17px] font-semibold tracking-wide">RE:ACT</span>
          </Link>
          <ModeBadge />
        </div>
        <div className="flex items-center gap-1">
          <button className="icon-btn" onClick={() => setModal({ kind: "search" })} aria-label="検索 (⌘K)" title="検索 (⌘K)">
            <Search size={17} />
          </button>
          <button className="icon-btn" onClick={() => setModal({ kind: "settings" })} aria-label="設定" title="設定">
            <Settings size={17} />
          </button>
          <button
            className="btn btn-primary ml-1"
            onClick={() => setModal({ kind: "newNote", themeId: selectedThemeId ?? undefined })}
          >
            <Plus size={15} />
            <span className="hidden sm:inline">New note</span>
          </button>
        </div>
      </header>

      <nav className="flex shrink-0 gap-5 pt-4 pb-2 text-[14px]" aria-label="メイン">
        {TABS.map((t) => {
          const active = t.href === "/" ? pathname === "/" : pathname.startsWith(t.href);
          return (
            <Link
              key={t.href}
              href={t.href}
              className={cn("transition-colors", active ? "font-medium text-fg" : "text-sub hover:text-fg")}
              aria-current={active ? "page" : undefined}
            >
              {t.label}
            </Link>
          );
        })}
      </nav>

      <main className="min-h-0 flex-1 overflow-y-auto lg:overflow-hidden">{hydrated ? children : <div className="p-8 text-sm text-sub">Loading…</div>}</main>

      <NewNoteModal
        open={modal.kind === "newNote"}
        defaultThemeId={modal.kind === "newNote" ? modal.themeId : undefined}
        onClose={() => setModal({ kind: "none" })}
      />
      <ThemeModal
        open={modal.kind === "theme"}
        themeId={modal.kind === "theme" ? modal.themeId : undefined}
        onClose={() => setModal({ kind: "none" })}
      />
      <SettingsModal open={modal.kind === "settings"} onClose={() => setModal({ kind: "none" })} />
      <SearchModal open={modal.kind === "search"} onClose={() => setModal({ kind: "none" })} />

      <div className="pointer-events-none fixed bottom-4 left-1/2 z-[60] flex -translate-x-1/2 flex-col gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            role="status"
            className={cn(
              "anim-in rounded-lg border px-4 py-2 text-[13px] shadow-xl",
              t.tone === "error" ? "border-conflict/50 bg-[#2a2020] text-conflict" : "border-line bg-panel text-fg",
            )}
          >
            {t.text}
          </div>
        ))}
      </div>
    </div>
  );
}
