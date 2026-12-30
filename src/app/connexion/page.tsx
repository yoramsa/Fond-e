import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "@/components/ui/lien";
import { PageSimple } from "@/components/ui/page-simple";
import { createClient } from "@/lib/supabase/server";
import { ConnexionForm } from "./form";

export const metadata: Metadata = { title: "Connexion" };

export default async function ConnexionPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) redirect("/");

  const { next } = await searchParams;
  return (
    <PageSimple titre="Bonjour" accueil>
      <p>Connectez-vous pour retrouver vos dossiers.</p>
      <ConnexionForm next={next} />
      <Link href="/mot-de-passe/oublie" className="lien">
        Mot de passe oublié ?
      </Link>
      <p className="petit">Pas encore d&apos;accès ? Il s&apos;ouvre sur invitation de l&apos;équipe Légalgo.</p>
    </PageSimple>
  );
}
