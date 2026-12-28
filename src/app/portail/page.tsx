import type { Metadata } from "next";
import { PageSimple } from "@/components/ui/page-simple";
import { Entree } from "./entree";

export const metadata: Metadata = {
  title: "Votre formalité",
  robots: { index: false, follow: false },
  referrer: "same-origin",
};

/** Porte d'entrée du client : la page lit le secret après le « # » et l'échange aussitôt. */
export default function PortailEntreePage() {
  return (
    <PageSimple titre="Ouverture de votre espace">
      <Entree />
      <noscript>
        <p>Pour ouvrir votre espace, autorisez JavaScript dans votre navigateur.</p>
      </noscript>
    </PageSimple>
  );
}
