"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { upsertDossierFacts } from "@/lib/workflow/facts";
import { evaluateRules } from "@/lib/rules/engine";
import { reconcile } from "@/lib/workflow/engine";
import { FACT_KEYS } from "@/lib/facts/schema";
import { FIELDS } from "@/lib/extract/dossierFields";

/**
 * Enregistre uniquement les informations envoyées (une seule correction ou
 * « tout confirmer ») : aucune n'est effacée si elle n'est pas dans le formulaire.
 */
export async function saveFieldsAction(dossierId: string, returnTo: string, formData: FormData) {
  try {
    await saveFields(dossierId, formData);
  } catch (err) {
    const m = err instanceof Error ? err.message : "Enregistrement impossible.";
    redirect(`${returnTo}${returnTo.includes("?") ? "&" : "?"}err=${encodeURIComponent(m.slice(0, 160))}`);
  }
  revalidatePath("/cabinet", "layout");
  redirect(returnTo);
}

async function saveFields(dossierId: string, formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Non authentifié.");

  const bundle = formData.get("__bundle");
  if (typeof bundle === "string" && bundle) {
    const parsed = JSON.parse(bundle) as Record<string, string>;
    for (const f of FIELDS) if (typeof parsed[f.name] === "string") formData.set(f.name, parsed[f.name]);
  }
  const facts: Record<string, string> = {};
  const associe: Record<string, string | number | null> = {};
  for (const f of FIELDS) {
    if (!formData.has(f.name)) continue;
    const value = String(formData.get(f.name) ?? "").trim();
    if (!value) continue;
    if (f.associe) associe[f.associe] = f.type === "number" ? Number(value.replace(",", ".")) : value;
    else if (f.key) facts[f.key] = value;
  }
  if (formData.has("beneficiaire_present")) {
    facts[FACT_KEYS.BENEFICIAIRE_EFFECTIF_INFOS] = formData.get("beneficiaire_effectif_disponible") ? "oui" : "non";
  }
  if (formData.has("civilite")) associe.civilite = formData.get("civilite") === "Mme" ? "Mme" : "M";

  if (Object.keys(associe).length > 0) {
    const { data: existing } = await supabase.from("associes").select("id").eq("dossier_id", dossierId).eq("position", 0).maybeSingle();
    if (existing) await supabase.from("associes").update(associe).eq("id", existing.id);
    else await supabase.from("associes").insert({ dossier_id: dossierId, position: 0, civilite: "M", est_dirigeant: true, ...associe });
  }
  if (Object.keys(facts).length > 0) await upsertDossierFacts(supabase, dossierId, facts, user.id, false);
  if (facts[FACT_KEYS.SOCIETE_NOM]) await supabase.from("dossiers").update({ societe_nom: facts[FACT_KEYS.SOCIETE_NOM] }).eq("id", dossierId);

  await evaluateRules(supabase, dossierId);
  await reconcile(supabase, dossierId);
}
