import type { Metadata, Viewport } from "next";
import { Cabin } from "next/font/google";
import { NOM_APPLI } from "@/lib/nom-appli";
import "./globals.css";

// Lettres rondes et larges, proches de celles du logo de Yaoundé.
const police = Cabin({ subsets: ["latin"], variable: "--police", display: "swap" });

export const metadata: Metadata = {
  title: NOM_APPLI,
  description: "Départs, membres et cotisations de votre club de golf",
  applicationName: NOM_APPLI,
  appleWebApp: { capable: true, title: NOM_APPLI, statusBarStyle: "default" },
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
