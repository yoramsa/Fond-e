import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { Suspense } from "react";
import { Progression } from "@/components/ui/progression";
import "./globals.css";

const newsreader = localFont({ src: "./polices/newsreader.woff2", weight: "200 800", variable: "--newsreader", display: "swap" });
const hanken = localFont({ src: "./polices/hanken-grotesk.woff2", weight: "100 900", variable: "--hanken", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Légalgo, les formalités des cabinets comptables", template: "%s · Légalgo" },
  description: "Légalgo prend en charge les formalités des cabinets d'expertise comptable.",
};
export const viewport: Viewport = { themeColor: "#183D34", viewportFit: "cover" };

// La politique de sécurité donne à chaque affichage un jeton unique : aucune page n'est figée.
export const dynamic = "force-dynamic";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" className={`${newsreader.variable} ${hanken.variable}`}>
      <body>
        <Suspense>
          <Progression />
        </Suspense>
        {children}
      </body>
    </html>
  );
}
