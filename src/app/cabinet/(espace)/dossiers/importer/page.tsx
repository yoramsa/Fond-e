import Link from "next/link";
import NewDossier from "./NewDossier";
import Icon from "@/components/v2/Icon";
import SubmitButton from "@/components/cabinet/SubmitButton";
import { getCabinetSession } from "@/lib/supabase/session";
import { createDemoDossierAction } from "./actions";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export default async function NouveauDossierPage() {
  const { isDemo } = await getCabinetSession();
  return (
    <div className="lg-page">
      <Link href="/cabinet/dossiers" className="lg-back"><Icon n="back" /> Dossiers</Link>
      <h1>Nouveau dossier</h1>
      <NewDossier />
      <section className="lg-card" aria-labelledby="demo-t">
        <h2 id="demo-t">{isDemo ? "Essayer avec un dossier fictif" : "Pas de dossier sous la main ?"}</h2>
        <p className="mute">Deux dossiers d&apos;exemple, avec uniquement des données inventées.</p>
        <div className="lg-grid2">
          {([
            ["complet", "SASU complète", "Toutes les pièces, sans erreur."],
            ["incomplet", "SASU incomplète", "Une pièce manquante, un scan illisible et des incohérences à résoudre."],
          ] as const).map(([k, t, d]) => (
            <div key={k} style={{ display: "grid", gap: 8 }}>
              <b>{t}</b>
              <span className="mute">{d}</span>
              {isDemo && (
                <form action={createDemoDossierAction.bind(null, k)}>
                  <SubmitButton className="lg-btn sm block" pendingText="Création du dossier…">Créer ce dossier fictif</SubmitButton>
                </form>
              )}
              <a className="lg-link" href={`/demo/legalgo-demo-sasu-${k}.zip`} download>Télécharger le ZIP d&apos;exemple</a>
            </div>
          ))}
        </div>
        {!isDemo && <p className="lg-note">La création de dossiers fictifs en un clic est réservée à l&apos;espace de démonstration ; ailleurs, importez le ZIP d&apos;exemple vous-même.</p>}
      </section>
    </div>
  );
}
