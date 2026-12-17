"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { runTask, completeHumanValidation, reconcile } from "@/lib/workflow/engine";
import { processImport } from "@/lib/import/processImport";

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
  revalidatePath(`/cabinet/dossiers/${dossierId}`);
  return { message };
}

export async function addPiecesAction(dossierId: string, formData: FormData): Promise<{ message: string; ok: boolean }> {
  const { supabase, userId } = await requireCabinetUser();
  const files = formData.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
  if (files.length === 0) return { ok: false, message: "Choisissez au moins un fichier." };
  const { data: dossier } = await supabase.from("dossiers").select("cabinet_id").eq("id", dossierId).maybeSingle();
  if (!dossier) return { ok: false, message: "Dossier introuvable." };
  try {
    const inputs = await Promise.all(files.map(async (f) => ({ filename: f.name, buffer: Buffer.from(await f.arrayBuffer()) })));
    const result = await processImport(supabase, {
      dossierId,
      cabinetId: dossier.cabinet_id as string,
      actorId: userId,
      files: inputs,
      source: "upload_direct",
    });
    await reconcile(supabase, dossierId);
    revalidatePath(`/cabinet/dossiers/${dossierId}`);
    const received = result.results.filter((r) => r.status === "recue").length;
    return { ok: true, message: `${result.results.length} fichier(s) importé(s), dont ${received} classé(s) automatiquement.` };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : "Échec de l'import." };
  }
}

export async function validateTaskAction(dossierId: string, dossierTaskId: string, approved: boolean, note?: string) {
  const { supabase, userId } = await requireCabinetUser();
  await completeHumanValidation(supabase, dossierId, dossierTaskId, userId, approved, note);
  revalidatePath(`/cabinet/dossiers/${dossierId}`);
}

export async function setWorkflowModeAction(dossierId: string, mode: "assiste" | "autonome") {
  const { supabase } = await requireCabinetUser();
  const { error } = await supabase.from("dossiers").update({ workflow_mode: mode }).eq("id", dossierId);
  if (error) throw new Error(error.message);
  revalidatePath(`/cabinet/dossiers/${dossierId}`);
}
