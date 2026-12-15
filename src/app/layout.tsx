import type { Metadata, Viewport } from "next";
import "./globals.css";
import { StoreProvider } from "@/lib/store/store";
import { AppShell } from "@/components/AppShell";

export const metadata: Metadata = {
  title: "RE:ACT — 気づきや知識を行動に変える、自分だけの第二の脳。",
  description: "記録から教訓を見いだし、行動へとつなげる個人知識管理アプリ。",
};

export const viewport: Viewport = {
  themeColor: "#1D1D1D",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ja" className="h-full">
      <body className="h-full overflow-hidden">
        <StoreProvider>
          <AppShell>{children}</AppShell>
        </StoreProvider>
      </body>
    </html>
  );
}
