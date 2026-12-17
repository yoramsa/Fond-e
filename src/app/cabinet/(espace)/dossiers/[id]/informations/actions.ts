"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { upsertDossierFacts, upsertAssocieUnique } from "@/lib/workflow/facts";
import { evaluateRules } from "@/lib/rules/engine";
import { reconcile } from "@/lib/workflow/engine";
import { FACT_KEYS } from "@/lib/facts/schema";

export async function saveInformationsAction(dossierId: string, formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Non authentifié.");
  const get = (name: string) => String(formData.get(name) ?? "").trim();

  const capital = get("capital_montant");
  await upsertAssocieUnique(
    supabase,
    dossierId,
    {
      civilite: get("civilite") === "Mme" ? "Mme" : "M",
      prenom: get("prenom"),
      nom: get("nom"),
      dateNaissance: get("date_naissance"),
      lieuNaissance: get("lieu_naissance"),
      nationalite: get("nationalite"),
      adresse: get("adresse"),
      codePostal: get("code_postal"),
      ville: get("ville"),
      apportEur: get("apport_eur") || capital,
    },
    false
  );
  await upsertDossierFacts(
    supabase,
    dossierId,
    {
      [FACT_KEYS.SOCIETE_NOM]: get("societe_nom"),
      [FACT_KEYS.SOCIETE_ACTIVITE]: get("societe_activite"),
      [FACT_KEYS.SIEGE_ADRESSE]: get("siege_adresse"),
      [FACT_KEYS.SIEGE_CODE_POSTAL]: get("siege_code_postal"),
      [FACT_KEYS.SIEGE_VILLE]: get("siege_ville"),
      [FACT_KEYS.CLOTURE_EXERCICE]: get("cloture_exercice"),
      [FACT_KEYS.CAPITAL_MONTANT]: capital,
      [FACT_KEYS.CAPITAL_LIBERE]: get("capital_libere"),
      [FACT_KEYS.CAPITAL_NOMBRE_ACTIONS]: get("capital_nombre_actions"),
      [FACT_KEYS.CAPITAL_VALEUR_NOMINALE]: get("capital_valeur_nominale"),
      [FACT_KEYS.PRESIDENT_NOM]: get("president_nom"),
      [FACT_KEYS.BENEFICIAIRE_EFFECTIF_INFOS]: formData.get("beneficiaire_effectif_disponible") ? "oui" : "non",
    },
    user.id,
    false
  );
  const nom = get("societe_nom");
  if (nom) await supabase.from("dossiers").update({ societe_nom: nom }).eq("id", dossierId);
  await evaluateRules(supabase, dossierId);
  await reconcile(supabase, dossierId);
  revalidatePath("/cabinet", "layout");
  redirect(`/cabinet/dossiers/${dossierId}`);
}
