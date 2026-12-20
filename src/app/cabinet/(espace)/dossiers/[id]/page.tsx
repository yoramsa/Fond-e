import Link from "next/link";
import { notFound } from "next/navigation";
import DossierPanel from "@/components/v2/DossierPanel";
import Icon from "@/components/v2/Icon";
import AddPieces from "@/components/cabinet/AddPieces";
import SubmitButton from "@/components/cabinet/SubmitButton";
import { getCabinetSession } from "@/lib/supabase/session";
import { getDossierDetail } from "@/lib/v2/detail";
import { setWorkflowModeAction, depotPrefixAction, addDepotAction } from "./actions";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export default async function DossierPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, isAdmin } = await getCabinetSession();
  const d = await getDossierDetail(supabase, id, { tasks: isAdmin });
  if (!d) notFound();

  async function setMode(formData: FormData) {
    "use server";
    await setWorkflowModeAction(id, formData.get("mode") === "assiste" ? "assiste" : "autonome");
  }

  return (
    <div className="lg-page">
      <Link href="/cabinet/dossiers" className="lg-back">
        <Icon n="back" /> Dossiers
      </Link>
      <DossierPanel d={d} full showTasks={isAdmin} />
      <section className="lg-card" id="ajouter">
        <h2>Ajouter des documents</h2>
        <p className="mute">Un seul document ajouté ne relance que les vérifications qui en dépendent.</p>
        <AddPieces actions={{ prefix: depotPrefixAction.bind(null, id), add: addDepotAction.bind(null, id) }} />
      </section>
      <details className="fold">
        <summary>Paramètres du dossier</summary>
        <form action={setMode} style={{ display: "grid", gap: 10 }}>
          <label className="lg-choice">
            <input type="radio" name="mode" value="autonome" defaultChecked={d.mode === "autonome"} />
            <span>
              <b>Autonome (recommandé)</b>
              <small>Légalgo avance seul jusqu&apos;à une validation qui vous revient.</small>
            </span>
          </label>
          <label className="lg-choice">
            <input type="radio" name="mode" value="assiste" defaultChecked={d.mode === "assiste"} />
            <span>
              <b>Assisté</b>
              <small>Vous déclenchez chaque étape automatique vous-même.</small>
            </span>
          </label>
          <SubmitButton className="lg-btn sm" pendingText="Enregistrement…">Enregistrer le mode</SubmitButton>
        </form>
      </details>
    </div>
  );
}
