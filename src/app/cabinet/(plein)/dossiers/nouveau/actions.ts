"use server";

import { requireCabinetMember } from "@/lib/auth/guards";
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
  /** Légalgo peut-il contacter le client ? « oui » ou « non », jamais supposé. */
  contact: string;
  /** Fiche choisie dans le répertoire. Sans elle, la base retrouve ou crée la fiche. */
  clientId: string | null;
}): Promise<CreateDossierResult> {
  const { supabase, user, cabinetId } = await requireCabinetMember();

  const formalityType = String(input.formalityType).trim();
  const clientFullName = String(input.clientFullName).trim().slice(0, 200);
  const clientEmail = String(input.clientEmail).trim().slice(0, 254);
  const companyName = String(input.companyName).trim().slice(0, 200);

  if (!isUuid(input.dossierId) || (input.clientId !== null && !isUuid(String(input.clientId)))) {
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

  if (input.contact !== "oui" && input.contact !== "non") {
    return { success: false, error: "Indiquez si Légalgo peut contacter directement votre client." };
  }

  const { error } = await supabase.from("dossiers").insert({
    id: input.dossierId,
    cabinet_id: cabinetId,
    formality_type: formalityType,
    client_full_name: clientFullName,
    client_email: clientEmail,
    company_name: companyName || null,
    contact_autorise: input.contact === "oui",
    created_by: user.id,
    ...(input.clientId ? { client_id: input.clientId } : {}),
  });

  if (error?.code === UNIQUE_VIOLATION) {
    const { data: existing } = await supabase
      .from("dossiers")
      .select("id")
      .eq("id", input.dossierId)
      .eq("cabinet_id", cabinetId)
      .maybeSingle();
    if (existing) return { success: true };
  }
  if (error?.code === "LG404") return { success: false, error: "La fiche de ce client n'existe plus. Revenez en arrière et choisissez-le de nouveau." };
  if (error) {
    console.error("[dossiers] création échouée", error);
    return { success: false, error: "Impossible de créer le dossier pour le moment. Réessayez." };
  }

  return { success: true };
}
