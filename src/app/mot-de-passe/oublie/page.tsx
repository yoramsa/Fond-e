import type { Metadata } from "next";
import { PageSimple } from "@/components/ui/page-simple";
import { OublieForm } from "./form";

export const metadata: Metadata = { title: "Mot de passe oublié", robots: { index: false, follow: false } };

export default function MotDePasseOubliePage() {
  return (
    <PageSimple titre="Mot de passe oublié" accueil>
      <OublieForm />
    </PageSimple>
  );
}
