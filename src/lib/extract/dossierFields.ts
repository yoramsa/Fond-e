import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { FACT_KEYS } from "../facts/schema";
import { ASSOCIE_KEYS, type Proposal } from "./fields";
import { loadProposals } from "./load";

export type FieldDef = { name: string; label: string; key?: string; associe?: string; type?: string; wide?: boolean; group: string };
export type Origin = "valide" | "piece" | "deduit" | "vide";
export type ResolvedField = FieldDef & {
  value: string;
  origin: Origin;
  hint?: string;
  sources: string[];
  conflict?: Proposal["conflict"];
};

export const GROUP_TITLES = ["Société et siège", "Capital", "Associé unique et président"] as const;

export const FIELDS: FieldDef[] = [
  { group: GROUP_TITLES[0], name: "societe_nom", label: "Nom de la société", key: FACT_KEYS.SOCIETE_NOM, wide: true },
  { group: GROUP_TITLES[0], name: "societe_activite", label: "Activité", key: FACT_KEYS.SOCIETE_ACTIVITE, wide: true },
  { group: GROUP_TITLES[0], name: "siege_adresse", label: "Adresse du siège", key: FACT_KEYS.SIEGE_ADRESSE, wide: true },
  { group: GROUP_TITLES[0], name: "siege_code_postal", label: "Code postal du siège", key: FACT_KEYS.SIEGE_CODE_POSTAL },
  { group: GROUP_TITLES[0], name: "siege_ville", label: "Ville du siège", key: FACT_KEYS.SIEGE_VILLE },
  { group: GROUP_TITLES[0], name: "cloture_exercice", label: "Clôture de l'exercice", key: FACT_KEYS.CLOTURE_EXERCICE },
  { group: GROUP_TITLES[1], name: "capital_montant", label: "Capital social (€)", key: FACT_KEYS.CAPITAL_MONTANT, type: "number" },
  { group: GROUP_TITLES[1], name: "capital_libere", label: "Capital libéré (€)", key: FACT_KEYS.CAPITAL_LIBERE, type: "number" },
  { group: GROUP_TITLES[1], name: "capital_nombre_actions", label: "Nombre d'actions", key: FACT_KEYS.CAPITAL_NOMBRE_ACTIONS, type: "number" },
  { group: GROUP_TITLES[1], name: "capital_valeur_nominale", label: "Valeur nominale (€)", key: FACT_KEYS.CAPITAL_VALEUR_NOMINALE, type: "number" },
  { group: GROUP_TITLES[2], name: "prenom", label: "Prénom de l'associé", associe: "prenom", key: ASSOCIE_KEYS.PRENOM },
  { group: GROUP_TITLES[2], name: "nom", label: "Nom de l'associé", associe: "nom", key: ASSOCIE_KEYS.NOM },
  { group: GROUP_TITLES[2], name: "date_naissance", label: "Date de naissance", associe: "date_naissance", key: ASSOCIE_KEYS.NAISSANCE_DATE, type: "date" },
  { group: GROUP_TITLES[2], name: "lieu_naissance", label: "Lieu de naissance", associe: "lieu_naissance", key: ASSOCIE_KEYS.NAISSANCE_LIEU },
  { group: GROUP_TITLES[2], name: "nationalite", label: "Nationalité", associe: "nationalite", key: ASSOCIE_KEYS.NATIONALITE },
  { group: GROUP_TITLES[2], name: "adresse", label: "Adresse personnelle", associe: "adresse", key: ASSOCIE_KEYS.ADRESSE, wide: true },
  { group: GROUP_TITLES[2], name: "code_postal", label: "Code postal (domicile)", associe: "code_postal", key: ASSOCIE_KEYS.CODE_POSTAL },
  { group: GROUP_TITLES[2], name: "ville", label: "Ville (domicile)", associe: "ville", key: ASSOCIE_KEYS.VILLE },
  { group: GROUP_TITLES[2], name: "apport_eur", label: "Apport (€)", associe: "apport_eur", key: ASSOCIE_KEYS.APPORT, type: "number" },
  { group: GROUP_TITLES[2], name: "president_nom", label: "Président", key: FACT_KEYS.PRESIDENT_NOM },
];

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();
const num = (s: string) => Number(s.replace(",", "."));

const REASONS: Record<string, string> = {
  societe_nom: "Saisi à la création du dossier",
  societe_activite: "Saisi à la création du dossier",
  cloture_exercice: "Valeur habituelle, à confirmer",
  prenom: "Lu dans la fiche client",
  nom: "Lu dans la fiche client",
  apport_eur: "Associé unique : apport égal au capital",
  president_nom: "Associé unique : président",
  capital_nombre_actions: "Capital ÷ valeur nominale",
  capital_valeur_nominale: "Capital ÷ nombre d'actions",
};

export type DossierFields = {
  dossier: { id: string; ref: string; societe_nom: string | null; nature: string | null };
  fields: ResolvedField[];
  beneficiaire: string | undefined;
};

/** Pour chaque information du dossier : valeur validée, lue dans une pièce, déduite, absente ou contradictoire. */
export async function resolveDossierFields(supabase: SupabaseClient, id: string): Promise<DossierFields | null> {
  const { data: dossier } = await supabase.from("dossiers").select("id, ref, societe_nom, nature").eq("id", id).maybeSingle();
  if (!dossier) return null;

  const [{ data: facts }, { data: associe }, proposals] = await Promise.all([
    supabase.from("dossier_facts").select("field_key, normalized_value, validation_status").eq("dossier_id", id),
    supabase.from("associes").select("*").eq("dossier_id", id).eq("position", 0).maybeSingle(),
    loadProposals(supabase, id),
  ]);

  const valid = new Map((facts ?? []).filter((f) => f.validation_status === "valide").map((f) => [f.field_key, f.normalized_value ?? ""]));
  const full = proposals.get(ASSOCIE_KEYS.NOM_COMPLET) ?? proposals.get(FACT_KEYS.PRESIDENT_NOM);
  const fullName = full?.value ?? "";
  const resolved = new Map<string, ResolvedField>();
  const got = (name: string) => resolved.get(name)?.value ?? "";

  const resolve = (f: FieldDef): ResolvedField => {
    const saved = f.associe ? (associe as Record<string, unknown> | null)?.[f.associe] : f.key ? valid.get(f.key) : undefined;
    if (saved !== undefined && saved !== null && String(saved).trim() !== "") return { ...f, value: String(saved), origin: "valide", sources: [] };

    const p = f.key ? proposals.get(f.key) : undefined;
    const created = (dossier.societe_nom ?? "").trim();
    if (f.name === "societe_nom" && p && created && fold(p.value) !== fold(created)) {
      const fromPieces = p.conflict.length ? p.conflict : [{ value: p.value, sources: p.sources }];
      return { ...f, value: "", origin: "piece", sources: [], conflict: [{ value: created, sources: ["création du dossier"] }, ...fromPieces] };
    }
    if (p?.conflict.length) return { ...f, value: "", origin: "piece", sources: p.conflict.flatMap((c) => c.sources), conflict: p.conflict };
    if (p) return { ...f, value: p.value, origin: "piece", hint: `Lu dans ${p.sources.join(", ")}`, sources: p.sources };

    const capital = got("capital_montant");
    const derived: Record<string, string> = {
      societe_nom: created,
      societe_activite: dossier.nature ?? "",
      cloture_exercice: "31 décembre",
      prenom: fullName.split(" ")[0] ?? "",
      nom: fullName.split(" ").slice(1).join(" "),
      apport_eur: capital,
      president_nom: `${got("prenom")} ${got("nom")}`.trim(),
      capital_nombre_actions: capital && got("capital_valeur_nominale") ? String(num(capital) / num(got("capital_valeur_nominale"))) : "",
      capital_valeur_nominale: capital && got("capital_nombre_actions") ? String(num(capital) / num(got("capital_nombre_actions"))) : "",
    };
    const value = derived[f.name];
    if (!value || value === "NaN" || value === "Infinity") return { ...f, value: "", origin: "vide", sources: [] };
    const sources = (f.name === "prenom" || f.name === "nom") && full ? full.sources : [];
    return { ...f, value, origin: "deduit", hint: sources.length ? `Lu dans ${sources.join(", ")}` : REASONS[f.name], sources };
  };

  for (let pass = 0; pass < 2; pass++) for (const f of FIELDS) resolved.set(f.name, resolve(f));

  return {
    dossier,
    fields: FIELDS.map((f) => resolved.get(f.name)!),
    beneficiaire: valid.get(FACT_KEYS.BENEFICIAIRE_EFFECTIF_INFOS) as string | undefined,
  };
}
