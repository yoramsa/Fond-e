"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { runTask, completeHumanValidation } from "@/lib/workflow/engine";

async function requireCabinetUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Non authentifié.");
  return { supabase, userId: user.id };
}

export async function triggerTaskAction(dossierId: string, dossierTaskId: string) {
  const { supabase, userId } = await requireCabinetUser();
  await runTask(supabase, dossierId, dossierTaskId, userId);
  revalidatePath(`/cabinet/dossiers/${dossierId}`);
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
