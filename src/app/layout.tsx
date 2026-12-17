import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Appli Golf",
  description: "Gestion de clubs de golf : membres, départs, compétitions, index",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
