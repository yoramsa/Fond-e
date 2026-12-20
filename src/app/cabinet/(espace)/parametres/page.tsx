import Link from "next/link";
import SubmitButton from "@/components/cabinet/SubmitButton";
import { getCabinetSession } from "@/lib/supabase/session";
import { resetDemoAction } from "../dossiers/importer/actions";

export const dynamic = "force-dynamic";

export default async function Parametres() {
  const { fullName, cabinetName, isDemo, isAdmin } = await getCabinetSession();
  return (
    <div className="lg-page">
      <h1>Paramètres</h1>
      <section className="lg-card">
        <h2>Profil</h2>
        <p>{fullName || "—"}</p>
        <p className="mute">{cabinetName}{isAdmin ? " · administrateur" : ""}</p>
      </section>
      {isAdmin && !isDemo && (
        <section className="lg-card">
          <h2>Espace de démonstration</h2>
          <p className="mute">Invitez une personne dans un espace séparé, avec uniquement des dossiers fictifs.</p>
          <Link href="/cabinet/demonstration" className="lg-btn">Inviter à la démonstration</Link>
        </section>
      )}
      {isDemo && (
        <section className="lg-card">
          <h2>Recommencer la démonstration</h2>
          <p className="mute">Supprime uniquement les dossiers fictifs de cet espace de démonstration.</p>
          <form action={resetDemoAction}>
            <SubmitButton className="lg-btn" pendingText="Réinitialisation…">Effacer les dossiers fictifs</SubmitButton>
          </form>
        </section>
      )}
    </div>
  );
}
