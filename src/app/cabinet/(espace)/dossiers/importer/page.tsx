import NewDossier from "./NewDossier";
import DemoChoice from "@/components/cabinet/DemoChoice";
import { DemoBanner } from "@/components/cabinet/DashboardView";
import { getCabinetSession } from "@/lib/supabase/session";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export default async function NouveauDossierPage() {
  const { isDemo } = await getCabinetSession();
  return (
    <div className="page">
      {isDemo && <DemoBanner />}
      {isDemo && <DemoChoice compact />}
      <header className="page-head">
        <h1>{isDemo ? "Importer un dossier anonymisé" : "Nouveau dossier"}</h1>
        <p>Choisissez la formalité, déposez les documents du client : Légalgo les lit, repère ce qui manque et prépare les actes.</p>
      </header>
      <NewDossier />
    </div>
  );
}
