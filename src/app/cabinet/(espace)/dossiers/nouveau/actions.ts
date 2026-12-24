"use server";

import { revalidatePath } from "next/cache";
import { requireCabinetMember } from "@/lib/auth/guards";
import { logEvent } from "@/lib/engine/audit";
import { isUuid } from "@/lib/engine/documents";

export type CreateDossierResult = { success: true } | { success: false; error: string };

const UNIQUE_VIOLATION = "23505";
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/**
 * L'identifiant du dossier est choisi par le formulaire : si la réponse se perd
 * et que l'envoi est relancé, on retrouve le même dossier au lieu d'en créer un second.
 */
export async function createDossierAction(input: {
  dossierId: string;
  formalityType: string;
  clientFullName: string;
  clientEmail: string;
  companyName: string;
}): Promise<CreateDossierResult> {
  const { supabase, user, cabinetId } = await requireCabinetMember();

  const formalityType = String(input.formalityType).trim();
  const clientFullName = String(input.clientFullName).trim().slice(0, 200);
  const clientEmail = String(input.clientEmail).trim().slice(0, 254);
  const companyName = String(input.companyName).trim().slice(0, 200);

  if (!isUuid(input.dossierId)) {
    return { success: false, error: "Demande invalide. Rechargez la page." };
  }
  if (!formalityType || !clientFullName || !clientEmail) {
    return {
      success: false,
      error: "Merci de renseigner la formalité, le nom et l'e-mail du client.",
    };
  }
  if (!EMAIL.test(clientEmail)) {
    return { success: false, error: "L'adresse e-mail du client n'est pas valide." };
  }

  const { data: dossier, error } = await supabase
    .from("dossiers")
    .insert({
      id: input.dossierId,
      cabinet_id: cabinetId,
      formality_type: formalityType,
      client_full_name: clientFullName,
      client_email: clientEmail,
      company_name: companyName || null,
      created_by: user.id,
    })
    .select("ref")
    .single();

  if (error?.code === UNIQUE_VIOLATION) {
    const { data: existing } = await supabase
      .from("dossiers")
      .select("id")
      .eq("id", input.dossierId)
      .eq("cabinet_id", cabinetId)
      .maybeSingle();
    if (existing) return { success: true };
  }
  if (error || !dossier) {
    console.error("[dossiers] création échouée", error);
    return { success: false, error: "Impossible de créer le dossier pour le moment. Réessayez." };
  }

  await logEvent(supabase, {
    cabinetId,
    dossierId: input.dossierId,
    category: "metier",
    actorUserId: user.id,
    eventType: "dossier_cree",
    messageHuman: `Dossier ${dossier.ref} créé pour ${clientFullName}${
      companyName ? ` (${companyName})` : ""
    }.`,
    detail: {
      formality_type: formalityType,
      client_email: clientEmail,
      company_name: companyName || null,
    },
  });

  revalidatePath("/cabinet");
  return { success: true };
}
