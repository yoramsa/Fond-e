import { redirect } from "next/navigation";
import { getCabinetSession } from "@/lib/supabase/session";
import InviteForm from "./InviteForm";

export const dynamic = "force-dynamic";

export default async function DemonstrationPage() {
  const { isDemo, isAdmin } = await getCabinetSession();
  if (isDemo || !isAdmin) redirect("/cabinet");
  return (
    <div className="page">
      <header className="page-head">
        <h1>Espace de démonstration</h1>
        <p>
          Un espace séparé de votre cabinet, avec uniquement des dossiers fictifs. La personne invitée ne voit aucun de vos dossiers réels, et vous ne voyez pas les
          siens.
        </p>
      </header>
      <section className="hero-next">
        <h2>Inviter quelqu&apos;un</h2>
        <p className="muted">Elle recevra un lien pour choisir son mot de passe, puis configurer la double authentification.</p>
        <InviteForm />
      </section>
    </div>
  );
}
