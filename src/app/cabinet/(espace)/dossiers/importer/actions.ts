"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { ensureWorkflowInstantiated, reconcile } from "@/lib/workflow/engine";
import { processImport, ImportValidationError, type ImportFileInput } from "@/lib/import/processImport";

export type ImportFormState = { error: string | null };

async function requireCabinetUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Non authentifié.");
  const { data: membership } = await supabase.from("cabinet_members").select("cabinet_id").eq("user_id", user.id).single();
  if (!membership) throw new Error("Aucun cabinet associé à cet utilisateur.");
  return { supabase, userId: user.id, cabinetId: membership.cabinet_id as string };
}

/**
 * Trouve l'utilisateur client existant pour cet e-mail, ou en crée un
 * (sans mot de passe : l'accès se fera par lien magique, cf. le parcours
 * B2C existant). Le client n'a pas besoin de session au moment de
 * l'import : le cabinet importe le dossier en son nom.
 */
async function findOrCreateClientUser(email: string): Promise<string> {
  const admin = createAdminClient();
  const normalized = email.trim().toLowerCase();

  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email: normalized,
    email_confirm: true,
  });
  if (!createError && created.user) return created.user.id;

  // L'utilisateur existe probablement déjà : on le retrouve par e-mail.
  // L'API admin ne propose pas de recherche directe par e-mail ; on
  // parcourt la liste paginée (limite assumée : quelques milliers de
  // clients, largement suffisant pour cette phase — voir ROADMAP.md).
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error || !data) break;
    const found = data.users.find((u) => u.email?.toLowerCase() === normalized);
    if (found) return found.id;
    if (data.users.length < 200) break;
  }

  throw new Error(`Impossible de résoudre le compte client pour ${email}${createError ? ` (${createError.message})` : ""}.`);
}

export async function createDossierAndImportAction(_prevState: ImportFormState, formData: FormData): Promise<ImportFormState> {
  const clientEmail = String(formData.get("client_email") ?? "").trim();
  const societeNom = String(formData.get("societe_nom") ?? "").trim();
  const activite = String(formData.get("activite") ?? "").trim();

  if (!clientEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clientEmail)) {
    return { error: "Adresse e-mail du client invalide." };
  }
  if (!societeNom) {
    return { error: "Le nom de la société est obligatoire." };
  }

  const files = formData
    .getAll("files")
    .filter((f): f is File => f instanceof File && f.size > 0);

  let dossierId: string;
  try {
    const { supabase, userId, cabinetId } = await requireCabinetUser();
    const clientId = await findOrCreateClientUser(clientEmail);

    const { data: dossier, error: dossierError } = await supabase
      .from("dossiers")
      .insert({
        client_id: clientId,
        client_email: clientEmail,
        cabinet_id: cabinetId,
        type: "creation",
        forme: "SASU",
        nature: activite || null,
        societe_nom: societeNom,
        submitted_at: new Date().toISOString(),
      })
      .select("id")
      .single();
    if (dossierError || !dossier) {
      return { error: `Échec de création du dossier : ${dossierError?.message ?? "inconnu"}.` };
    }
    dossierId = dossier.id;

    await ensureWorkflowInstantiated(supabase, dossierId);

    if (files.length > 0) {
      const fileInputs: ImportFileInput[] = await Promise.all(
        files.map(async (f) => ({ filename: f.name, buffer: Buffer.from(await f.arrayBuffer()) }))
      );
      await processImport(supabase, {
        dossierId,
        cabinetId,
        actorId: userId,
        files: fileInputs,
        source: "upload_direct",
      });
    }

    await reconcile(supabase, dossierId);
  } catch (err) {
    if (err instanceof ImportValidationError) return { error: err.message };
    return { error: err instanceof Error ? err.message : "Échec de l'import." };
  }

  revalidatePath("/cabinet", "layout");
  redirect(`/cabinet/dossiers/${dossierId}`);
}
