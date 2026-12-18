import NewDossier from "./NewDossier";
import DemoChoice from "@/components/cabinet/DemoChoice";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export default function NouveauDossierPage() {
  return (
    <div className="page">
      <header className="page-head">
        <h1>Nouveau dossier</h1>
        <p>Choisissez la formalité, déposez les documents du client : Légalgo les lit, repère ce qui manque et prépare les actes.</p>
      </header>
      <NewDossier />
      <DemoChoice />
    </div>
  );
}
