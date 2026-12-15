"use client";

import { X } from "lucide-react";

/** Mobile-only bottom sheet used for note details (hidden on lg and up). */
export function BottomSheet({ onClose, children }: { onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-40 flex items-end lg:hidden" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="anim-in relative max-h-[78dvh] w-full overflow-y-auto rounded-t-2xl border-t border-line bg-panel px-5 pb-8">
        <div className="sticky top-0 z-10 -mx-5 flex h-11 items-center justify-center bg-panel px-5">
          <span className="h-1 w-10 rounded-full bg-line" />
          <button className="icon-btn absolute right-3" onClick={onClose} aria-label="閉じる">
            <X size={17} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
