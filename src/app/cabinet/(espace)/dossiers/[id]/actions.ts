"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { runTask, completeHumanValidation, reconcile } from "@/lib/workflow/engine";
import { cabinetContext, depotPrefix, processDepot, type DepotFile } from "@/lib/import/depot";

async function requireCabinetUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Non authentifié.");
  return { supabase, userId: user.id };
}

export async function triggerTaskAction(dossierId: string, dossierTaskId: string): Promise<{ message: string | null }> {
  const { supabase, userId } = await requireCabinetUser();
  const status = await runTask(supabase, dossierId, dossierTaskId, userId);
  let message: string | null = null;
  if (status === "bloquee" || status === "echec") {
    const { data } = await supabase
      .from("workflow_events")
      .select("detail")
      .eq("dossier_task_id", dossierTaskId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    message = `${status === "echec" ? "Échec" : "Toujours en attente"} : ${data?.detail ?? "raison non précisée."}`;
  }
  revalidatePath("/cabinet", "layout");
  return { message };
}

export async function depotPrefixAction(dossierId: string): Promise<string> {
  const supabase = await createClient();
  const { cabinetId } = await cabinetContext(supabase);
  const { data } = await supabase.from("dossiers").select("id").eq("id", dossierId).eq("cabinet_id", cabinetId).maybeSingle();
  if (!data) throw new Error("Dossier introuvable.");
  return depotPrefix(cabinetId, dossierId);
}

export async function addDepotAction(dossierId: string, files: DepotFile[]): Promise<{ ok: boolean; message: string }> {
  try {
    const supabase = await createClient();
    const result = await processDepot(supabase, dossierId, files);
    revalidatePath("/cabinet", "layout");
    const received = result.results.filter((r) => r.status === "recue").length;
    return { ok: true, message: `${result.results.length} fichier(s) ajouté(s), dont ${received} reconnu(s).` };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : "Échec de l'import." };
  }
}

export async function validateTaskAction(dossierId: string, dossierTaskId: string, approved: boolean, note?: string) {
  const { supabase, userId } = await requireCabinetUser();
  await completeHumanValidation(supabase, dossierId, dossierTaskId, userId, approved, note);
  revalidatePath("/cabinet", "layout");
}

export async function setWorkflowModeAction(dossierId: string, mode: "assiste" | "autonome") {
  const { supabase } = await requireCabinetUser();
  const { error } = await supabase.from("dossiers").update({ workflow_mode: mode }).eq("id", dossierId);
  if (error) throw new Error(error.message);
  revalidatePath("/cabinet", "layout");
}

/** Lit le prochain lot de PDF / photos en attente et renvoie l'état de chaque document. */
export async function analyseNextAction(dossierId: string) {
  const { supabase } = await requireCabinetUser();
  const { analyzePending, documentStates } = await import("@/lib/import/analyze");
  const { done, remaining } = await analyzePending(supabase, dossierId, 6_000);
  if (remaining === 0) {
    const { markDemoIfFictitious } = await import("@/lib/import/depot");
    await markDemoIfFictitious(supabase, dossierId);
    await reconcile(supabase, dossierId);
    revalidatePath(`/cabinet/dossiers/${dossierId}`, "layout");
  }
  return { done, remaining, docs: await documentStates(supabase, dossierId) };
}

/** Le cabinet choisit de se passer d'un document illisible. */
export async function ignorePieceAction(dossierId: string, pieceId: string) {
  const { supabase } = await requireCabinetUser();
  await supabase
    .from("pieces")
    .update({ status: "quarantaine", quarantine_reason: "Illisible, écarté par le cabinet." })
    .eq("id", pieceId)
    .eq("dossier_id", dossierId)
    .eq("status", "illisible");
  await reconcile(supabase, dossierId);
  revalidatePath(`/cabinet/dossiers/${dossierId}`, "layout");
}
