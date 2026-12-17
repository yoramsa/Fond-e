import ImportDropzone from "./ImportDropzone";

export const dynamic = "force-dynamic";

export default function ImporterDossierPage() {
  return (
    <div className="page">
      <header className="page-head">
        <h1>Importer un dossier</h1>
        <p>Déposez les pièces du client : Légalgo les classe, repère les doublons et démarre le parcours SASU.</p>
      </header>
      <ImportDropzone />
    </div>
  );
}
