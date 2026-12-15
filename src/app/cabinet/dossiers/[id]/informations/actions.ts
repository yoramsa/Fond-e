"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { upsertDossierFacts, upsertAssocieUnique } from "@/lib/workflow/facts";
import { FACT_KEYS } from "@/lib/facts/schema";

async function requireCabinetUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Non authentifié.");
  return { supabase, userId: user.id };
}

export async function saveSocieteAction(dossierId: string, formData: FormData) {
  const { supabase, userId } = await requireCabinetUser();
  await upsertDossierFacts(
    supabase,
    dossierId,
    {
      [FACT_KEYS.SOCIETE_NOM]: String(formData.get("societe_nom") ?? ""),
      [FACT_KEYS.SOCIETE_ACTIVITE]: String(formData.get("societe_activite") ?? ""),
      [FACT_KEYS.SIEGE_ADRESSE]: String(formData.get("siege_adresse") ?? ""),
      [FACT_KEYS.SIEGE_CODE_POSTAL]: String(formData.get("siege_code_postal") ?? ""),
      [FACT_KEYS.SIEGE_VILLE]: String(formData.get("siege_ville") ?? ""),
      [FACT_KEYS.CLOTURE_EXERCICE]: String(formData.get("cloture_exercice") ?? ""),
    },
    userId
  );
  revalidatePath(`/cabinet/dossiers/${dossierId}`);
  revalidatePath(`/cabinet/dossiers/${dossierId}/informations`);
}

export async function saveCapitalAction(dossierId: string, formData: FormData) {
  const { supabase, userId } = await requireCabinetUser();
  await upsertDossierFacts(
    supabase,
    dossierId,
    {
      [FACT_KEYS.CAPITAL_MONTANT]: String(formData.get("capital_montant") ?? ""),
      [FACT_KEYS.CAPITAL_LIBERE]: String(formData.get("capital_libere") ?? ""),
      [FACT_KEYS.CAPITAL_NOMBRE_ACTIONS]: String(formData.get("capital_nombre_actions") ?? ""),
      [FACT_KEYS.CAPITAL_VALEUR_NOMINALE]: String(formData.get("capital_valeur_nominale") ?? ""),
      [FACT_KEYS.PRESIDENT_NOM]: String(formData.get("president_nom") ?? ""),
      [FACT_KEYS.BENEFICIAIRE_EFFECTIF_INFOS]: formData.get("beneficiaire_effectif_disponible") ? "oui" : "non",
    },
    userId
  );
  revalidatePath(`/cabinet/dossiers/${dossierId}`);
  revalidatePath(`/cabinet/dossiers/${dossierId}/informations`);
}

export async function saveAssocieAction(dossierId: string, formData: FormData) {
  const { supabase } = await requireCabinetUser();
  await upsertAssocieUnique(supabase, dossierId, {
    civilite: formData.get("civilite") === "Mme" ? "Mme" : "M",
    prenom: String(formData.get("prenom") ?? ""),
    nom: String(formData.get("nom") ?? ""),
    dateNaissance: String(formData.get("date_naissance") ?? ""),
    lieuNaissance: String(formData.get("lieu_naissance") ?? ""),
    nationalite: String(formData.get("nationalite") ?? ""),
    adresse: String(formData.get("adresse") ?? ""),
    codePostal: String(formData.get("code_postal") ?? ""),
    ville: String(formData.get("ville") ?? ""),
    apportEur: String(formData.get("apport_eur") ?? ""),
  });
  revalidatePath(`/cabinet/dossiers/${dossierId}`);
  revalidatePath(`/cabinet/dossiers/${dossierId}/informations`);
}
