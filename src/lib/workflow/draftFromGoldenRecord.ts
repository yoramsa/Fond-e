import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Associe, DraftData } from "../questionnaire";
import { freshDraft } from "../questionnaire";
import { FACT_KEYS } from "../facts/schema";

/**
 * Reconstruit les types attendus par le générateur de statuts
 * (lib/statutsSasu.ts, hérité du flux B2C) à partir de la source de
 * données unique du dossier (golden record : dossier_facts + associes).
 * Permet de régénérer un projet de statuts à tout moment depuis la
 * seule base, sans dépendre d'un état de session du questionnaire.
 */
export async function draftFromGoldenRecord(
  supabase: SupabaseClient,
  dossierId: string
): Promise<{ data: DraftData; associes: Associe[] } | null> {
  const [{ data: facts }, { data: associesRows }] = await Promise.all([
    supabase.from("dossier_facts").select("field_key, normalized_value, raw_value, validation_status").eq("dossier_id", dossierId),
    supabase
      .from("associes")
      .select("civilite, prenom, nom, date_naissance, lieu_naissance, nationalite, adresse, code_postal, ville, apport_eur")
      .eq("dossier_id", dossierId)
      .order("position", { ascending: true }),
  ]);

  const factMap: Record<string, string> = {};
  for (const f of facts ?? []) {
    if (f.validation_status !== "valide") continue;
    factMap[f.field_key] = f.normalized_value ?? f.raw_value ?? "";
  }

  if (!factMap[FACT_KEYS.SOCIETE_NOM] || !associesRows || associesRows.length === 0) {
    return null; // données insuffisantes pour générer un projet de statuts
  }

  const data: DraftData = {
    ...freshDraft(),
    nom: factMap[FACT_KEYS.SOCIETE_NOM] ?? "",
    activite: factMap[FACT_KEYS.SOCIETE_ACTIVITE] ?? "",
    capital: factMap[FACT_KEYS.CAPITAL_MONTANT] ?? "0",
    valeurNominale: factMap[FACT_KEYS.CAPITAL_VALEUR_NOMINALE] ?? "1",
    siege: "local",
    adresse: factMap[FACT_KEYS.SIEGE_ADRESSE] ?? "",
    codePostal: factMap[FACT_KEYS.SIEGE_CODE_POSTAL] ?? "",
    ville: factMap[FACT_KEYS.SIEGE_VILLE] ?? "",
    cloture: factMap[FACT_KEYS.CLOTURE_EXERCICE] ?? "31 décembre",
    dirigeantIdx: "0",
    nonCondamnation: true,
  };

  const associes: Associe[] = associesRows.map((a) => ({
    civilite: (a.civilite as "M" | "Mme") ?? "M",
    prenom: a.prenom ?? "",
    nom: a.nom ?? "",
    dateNaissance: a.date_naissance ?? "",
    lieuNaissance: a.lieu_naissance ?? "",
    nationalite: a.nationalite ?? "",
    adresse: a.adresse ?? "",
    codePostal: a.code_postal ?? "",
    ville: a.ville ?? "",
    apportEur: String(a.apport_eur ?? ""),
  }));

  return { data, associes };
}
