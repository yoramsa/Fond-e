"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { ensureWorkflowInstantiated, reconcile } from "@/lib/workflow/engine";
import { processImport, ImportValidationError } from "@/lib/import/processImport";
import { cabinetContext, depotPrefix, processDepot, markDemoIfFictitious, type DepotFile } from "@/lib/import/depot";

export type CreateResult = { ok: true; dossierId: string; prefix: string } | { ok: false; error: string };

async function createDossier(name: string, email: string, activite: string, fictitious: boolean) {
  const supabase = await createClient();
  const { cabinetId, isDemo: demoCabinet } = await cabinetContext(supabase);
  if (fictitious && !demoCabinet) throw new Error("Les dossiers fictifs se créent dans l'espace de démonstration.");
  // Dans l'espace de démonstration, tout dossier est fictif et effaçable.
  const isDemo = demoCabinet || fictitious;
  const { data, error } = await supabase
    .from("dossiers")
    .insert({
      client_email: email,
      cabinet_id: cabinetId,
      type: "creation",
      forme: "SASU",
      nature: activite || null,
      societe_nom: name || null,
      submitted_at: new Date().toISOString(),
      workflow_mode: "autonome",
      is_demo: isDemo,
    })
    .select("id")
    .single();
  if (error || !data) throw new Error(`Création du dossier impossible : ${error?.message ?? "erreur inconnue"}.`);
  await ensureWorkflowInstantiated(supabase, data.id);
  return { supabase, cabinetId, dossierId: data.id as string };
}

export async function createDossierAction(input: { societeNom: string; clientEmail: string; activite: string }): Promise<CreateResult> {
  const email = input.clientEmail.trim();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: "L'adresse e-mail du client n'est pas valide." };
  try {
    const { cabinetId, dossierId } = await createDossier(input.societeNom.trim().slice(0, 120), email, input.activite.trim().slice(0, 200), false);
    return { ok: true, dossierId, prefix: depotPrefix(cabinetId, dossierId) };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Création du dossier impossible." };
  }
}

export async function analyseDepotAction(dossierId: string, files: DepotFile[]): Promise<{ ok: boolean; error?: string }> {
  try {
    const supabase = await createClient();
    if (files.length) {
      await processDepot(supabase, dossierId, files);
      await markDemoIfFictitious(supabase, dossierId);
    }
    else await reconcile(supabase, dossierId);
    revalidatePath("/cabinet", "layout");
    return { ok: true };
  } catch (err) {
    if (err instanceof ImportValidationError) return { ok: false, error: err.message };
    return { ok: false, error: err instanceof Error ? err.message : "Analyse impossible." };
  }
}

/** Crée un dossier fictif à partir d'un des deux ZIP de démonstration, analysé comme un vrai import. */
export async function createDemoDossierAction(kind: "complet" | "incomplet") {
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
  const zipName = kind === "complet" ? "legalgo-demo-sasu-complet.zip" : "legalgo-demo-sasu-incomplet.zip";
  const res = await fetch(`${origin}/demo/${zipName}`, { cache: "no-store" });
  if (!res.ok) throw new Error("Fichiers de démonstration indisponibles.");
  const buffer = Buffer.from(await res.arrayBuffer());

  const name = kind === "complet" ? "DÉMO Horizon Conseil" : "DÉMO Atelier Lumen";
  const { supabase, cabinetId, dossierId } = await createDossier(name, "client.demo@exemple.fr", "", true);
  const {
    data: { user },
  } = await supabase.auth.getUser();
  await processImport(supabase, { dossierId, cabinetId, actorId: user!.id, files: [{ filename: zipName, buffer }], source: "upload_direct" });
  await reconcile(supabase, dossierId);
  revalidatePath("/cabinet", "layout");
  redirect(`/cabinet/dossiers/${dossierId}/analyse`);
}

/** Supprime tous les dossiers de démonstration du cabinet (et uniquement eux). */
export async function resetDemoAction() {
  const supabase = await createClient();
  const { cabinetId } = await cabinetContext(supabase);
  const { data: demos } = await supabase.from("dossiers").select("id").eq("is_demo", true).eq("cabinet_id", cabinetId);
  const ids = (demos ?? []).map((d) => d.id);
  if (ids.length) {
    const { data: pieces } = await supabase.from("pieces").select("storage_path").in("dossier_id", ids).not("storage_path", "is", null);
    const paths = (pieces ?? []).map((p) => p.storage_path as string).filter((p) => p.startsWith(`${cabinetId}/`));
    if (paths.length) await createAdminClient().storage.from("pieces").remove(paths);
    const { error } = await supabase.rpc("purge_demo_dossiers");
    if (error) throw new Error(`Réinitialisation impossible : ${error.message}`);
  }
  revalidatePath("/cabinet", "layout");
  redirect("/cabinet");
}

export type InviteState = { message: string | null; error: string | null; link: string | null };

/** Invite une personne dans l'espace de démonstration (réservé aux administrateurs d'un cabinet réel). */
export async function inviteDemoAction(_prev: InviteState, formData: FormData): Promise<InviteState> {
  const supabase = await createClient();
  const { isAdmin, isDemo } = await cabinetContext(supabase);
  if (!isAdmin || isDemo) return { message: null, error: "Seul un administrateur du cabinet peut inviter.", link: null };
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { message: null, error: "Adresse e-mail invalide.", link: null };
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
  try {
    const { inviteToDemo } = await import("@/lib/auth/demoAccess");
    const { sent, link } = await inviteToDemo(email, String(formData.get("name") ?? "").trim(), origin);
    return sent
      ? { message: `Invitation envoyée à ${email}.`, error: null, link: null }
      : { message: `L'e-mail n'a pas pu partir : transmettez vous-même ce lien personnel à ${email} (valable 24 h).`, error: null, link };
  } catch (err) {
    return { message: null, error: err instanceof Error ? err.message : "Invitation impossible.", link: null };
  }
}
