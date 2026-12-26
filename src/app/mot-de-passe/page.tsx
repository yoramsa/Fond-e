import type { Metadata } from "next";
import { PageSimple } from "@/components/ui/page-simple";
import { MotDePasseForm } from "./form";

export const metadata: Metadata = {
  title: "Nouveau mot de passe",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function MotDePassePage() {
  return (
    <PageSimple titre="Nouveau mot de passe">
      <MotDePasseForm />
    </PageSimple>
  );
}
