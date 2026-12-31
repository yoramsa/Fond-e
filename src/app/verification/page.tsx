import type { Metadata } from "next";
import type { Route } from "next";
import { redirect } from "next/navigation";
import { signOutAction } from "@/app/actions";
import { PageSimple } from "@/components/ui/page-simple";
import { secondFacteur } from "@/lib/auth/guards";
import { pageDeRetour } from "@/lib/auth/suite";
import { Installer, Saisir } from "./form";

export const metadata: Metadata = { title: "Vérification" };

/** Second code de l'équipe et de l'administration. Les autres comptes passent sans rien voir. */
export default async function VerificationPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const [etat, { next }] = await Promise.all([secondFacteur(), searchParams]);
  if (etat === null) redirect("/connexion");
  if (etat === "non" || etat === "fait") redirect(pageDeRetour(next) as Route);

  return (
    <PageSimple titre={etat === "saisir" ? "Votre code" : "Protégez votre compte"}>
      {etat === "saisir" ? <Saisir next={next} /> : <Installer next={next} />}
      <form action={signOutAction}>
        <button type="submit" className="lien">
          Se déconnecter
        </button>
      </form>
    </PageSimple>
  );
}
