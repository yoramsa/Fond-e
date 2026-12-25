import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Légalgo — Formaliste numérique",
  description: "Légalgo prend en charge les formalités des cabinets d'expertise comptable.",
};

// La politique de sécurité donne à chaque affichage un jeton unique : aucune page n'est figée.
export const dynamic = "force-dynamic";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
