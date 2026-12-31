import { redirect } from "next/navigation";
import { signOutAction } from "@/app/actions";
import { PageSimple } from "@/components/ui/page-simple";
import { identifierOuVerifier } from "@/lib/auth/guards";
import { Presentation } from "./presentation";

/** Mène chacun à son espace ; présente Légalgo à qui n'est pas connecté. */
export default async function HomePage() {
  const personne = await identifierOuVerifier();
  if (!personne) return <Presentation />;
  if (personne.equipe) redirect("/equipe");
  if (personne.cabinetId) redirect("/cabinet");
  if (personne.admin) redirect("/console");
  return (
    <PageSimple icone="lock-simple" titre="Aucun espace ouvert">
      <p>Votre compte n&apos;a plus d&apos;accès. Contactez un responsable de votre cabinet, ou votre interlocuteur Légalgo.</p>
      <form action={signOutAction}>
        <button type="submit" className="btn btn1">
          Se déconnecter
        </button>
      </form>
    </PageSimple>
  );
}
