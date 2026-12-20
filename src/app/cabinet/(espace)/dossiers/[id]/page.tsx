import Link from "next/link";
import { notFound } from "next/navigation";
import AddPieces from "@/components/cabinet/AddPieces";
import SubmitButton from "@/components/cabinet/SubmitButton";
import DossierFrame, { SituationCard } from "@/components/v2/DossierFrame";
import { getCabinetSession } from "@/lib/supabase/session";
import { getDossierActions } from "@/lib/v2/dossierActions";
import { actionsLabel } from "@/lib/v2/buildActions";
import { withBack } from "@/lib/v2/backLink";
import { setWorkflowModeAction, depotPrefixAction, addDepotAction } from "./actions";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export default async function Resume({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ b?: string }> }) {
  const [{ id }, { b }] = await Promise.all([params, searchParams]);
  const { supabase, cabinetId } = await getCabinetSession();
  const info = await getDossierActions(supabase, id, { cabinetId: cabinetId ?? undefined });
  if (!info) notFound();
  const { situation: s } = info;
  const { data: mode } = await supabase.from("dossiers").select("workflow_mode").eq("id", id).maybeSingle();

  async function setMode(formData: FormData) {
    "use server";
    await setWorkflowModeAction(id, formData.get("mode") === "assiste" ? "assiste" : "autonome");
  }

  return (
    <DossierFrame id={id} tab="resume" b={b} situation={s}>
      <SituationCard s={s}>
        {s.state === "action" && (
          <Link href={withBack(`/cabinet/dossiers/${id}/actions`, b)} className="lg-btn primary block">
            {actionsLabel(info.actions.length)}
          </Link>
        )}
        {s.state === "analyse" && info.analysing && (
          <Link href={withBack(`/cabinet/dossiers/${id}/analyse`, b)} className="lg-btn primary block">
            Suivre l&apos;analyse
          </Link>
        )}
        {s.state === "attente" && s.headline.startsWith("En attente de :") && (
          <details className="fold" open>
            <summary>Ajouter le document reçu</summary>
            <AddPieces actions={{ prefix: depotPrefixAction.bind(null, id), add: addDepotAction.bind(null, id) }} />
          </details>
        )}
      </SituationCard>

      {s.state !== "action" && info.confirmReception && (
        <section className="lg-card">
          <h2>Statuts signés reçus ?</h2>
          <p className="mute">Si le client vous a remis les statuts signés, confirmez-le dans l&apos;onglet Actions : le dossier reprend alors à l&apos;étape suivante.</p>
          <Link href={withBack(`/cabinet/dossiers/${id}/actions`, b)} className="lg-btn block">Ouvrir l&apos;onglet Actions</Link>
        </section>
      )}

      <details className="fold">
        <summary>Paramètres du dossier</summary>
        <form action={setMode} style={{ display: "grid", gap: 10 }}>
          <label className="lg-choice">
            <input type="radio" name="mode" value="autonome" defaultChecked={mode?.workflow_mode !== "assiste"} />
            <span>
              <b>Autonome (recommandé)</b>
              <small>Légalgo avance seul jusqu&apos;à une validation qui vous revient.</small>
            </span>
          </label>
          <label className="lg-choice">
            <input type="radio" name="mode" value="assiste" defaultChecked={mode?.workflow_mode === "assiste"} />
            <span>
              <b>Assisté</b>
              <small>Vous déclenchez chaque étape automatique vous-même.</small>
            </span>
          </label>
          <SubmitButton className="lg-btn sm" pendingText="Enregistrement…">Enregistrer le mode</SubmitButton>
        </form>
      </details>
    </DossierFrame>
  );
}
