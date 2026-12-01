import type { Metadata } from "next";
import "./globals.css";
import { BypassBanner } from "@/components/BypassBanner";

export const metadata: Metadata = {
  title: { default: "澤ゼミ活動ログ", template: "%s — 澤ゼミ活動ログ" },
  description: "澤ゼミの学び・記録を蓄積して共有する仕組み",
  robots: { index: false, follow: false },
  icons: { icon: "/favicon.svg" },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover" as const,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ja">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&family=Geist+Mono:wght@400;500&family=Noto+Sans+JP:wght@400;500;600;700&family=Zen+Old+Mincho:wght@400;600&display=swap"
        />
      </head>
      <body>
        <BypassBanner />
        {children}
      </body>
    </html>
  );
}
