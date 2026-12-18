import { createDemoDossierAction } from "@/app/cabinet/(espace)/dossiers/importer/actions";
import SubmitButton from "./SubmitButton";

/** Dossiers fictifs : créés en un clic, ou téléchargés pour les importer soi-même. */
export default function DemoChoice({ compact = false }: { compact?: boolean }) {
  return (
    <section className="demo-box" aria-labelledby="demo-title">
      <h2 id="demo-title">{compact ? "Essayer avec un dossier fictif" : "Pas de dossier sous la main ?"}</h2>
      <p className="muted">Deux dossiers de démonstration, avec uniquement des données inventées. Vous pourrez les effacer à tout moment.</p>
      <div className="demo-grid">
        <div>
          <strong>SASU complète</strong>
          <span>Tous les documents, sans erreur : le dossier va jusqu&apos;aux statuts.</span>
          <form action={createDemoDossierAction.bind(null, "complet")}>
            <SubmitButton className="btn sm">Créer ce dossier</SubmitButton>
          </form>
          <a href="/demo/legalgo-demo-sasu-complet.zip" download>
            ou télécharger le ZIP pour l&apos;importer vous-même
          </a>
        </div>
        <div>
          <strong>SASU incomplète</strong>
          <span>Une pièce manquante et des incohérences volontaires à résoudre.</span>
          <form action={createDemoDossierAction.bind(null, "incomplet")}>
            <SubmitButton className="btn sm">Créer ce dossier</SubmitButton>
          </form>
          <a href="/demo/legalgo-demo-sasu-incomplet.zip" download>
            ou télécharger le ZIP pour l&apos;importer vous-même
          </a>
        </div>
      </div>
    </section>
  );
}
