import type { Metadata, Viewport } from "next";
import { Cabin } from "next/font/google";
import "./globals.css";

// Lettres rondes et larges, proches de celles du logo de Yaoundé.
const police = Cabin({ subsets: ["latin"], variable: "--police", display: "swap" });

export const metadata: Metadata = {
  title: "Appli Golf",
  description: "Départs, membres et cotisations de votre club de golf",
  applicationName: "Appli Golf",
  appleWebApp: { capable: true, title: "Appli Golf", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#00501c",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr" className={`h-full antialiased ${police.variable}`}>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
