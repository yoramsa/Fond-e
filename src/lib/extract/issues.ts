import type { ResolvedField } from "./dossierFields";

export type Choice = { value: string; sources: string[]; bundle?: Record<string, string> };
export type Issue = { id: string; title: string; detail: string; fields: string[]; choices?: Choice[] };
export type RuleResult = { code: string; status: string; message: string | null; description: string };

const num = (s: string | undefined) => (s ? Number(s.replace(",", ".")) : NaN);
const eur = (n: number) => `${n.toLocaleString("fr-FR")} €`;

/** Fichiers ou règles en désaccord : chaque point indique les champs à corriger. */
export function findIssues(fields: ResolvedField[], rules: RuleResult[]): Issue[] {
  const by = new Map(fields.map((f) => [f.name, f]));
  const issues: Issue[] = [];

  const SIEGE = ["siege_adresse", "siege_code_postal", "siege_ville"];
  if (SIEGE.some((n) => by.get(n)?.conflict)) {
    const sources = [...new Set(SIEGE.flatMap((n) => (by.get(n)?.conflict ?? []).flatMap((c) => c.sources)))];
    const pick = (n: string, src: string) => by.get(n)?.conflict?.find((c) => c.sources.includes(src))?.value ?? by.get(n)?.value ?? "";
    const choices: Choice[] = sources.map((src) => {
      const bundle = Object.fromEntries(SIEGE.map((n) => [n, pick(n, src)]));
      return { value: `${bundle.siege_adresse}, ${bundle.siege_code_postal} ${bundle.siege_ville}`, sources: [src], bundle };
    });
    issues.push({
      id: "conflit-siege",
      title: "Adresse du siège : les documents ne disent pas la même chose",
      detail: choices.map((c) => `« ${c.value} » (${c.sources.join(", ")})`).join(" contre "),
      fields: SIEGE,
      choices,
    });
  }

  for (const f of fields) {
    if (!f.conflict || SIEGE.includes(f.name)) continue;
    issues.push({
      id: `conflit-${f.name}`,
      title: `${f.label} : les documents ne disent pas la même chose`,
      detail: f.conflict.map((c) => `« ${c.value} » (${c.sources.join(", ")})`).join(" contre "),
      fields: [f.name],
      choices: f.conflict,
    });
  }

  const capital = num(by.get("capital_montant")?.value);
  const actions = num(by.get("capital_nombre_actions")?.value);
  const nominal = num(by.get("capital_valeur_nominale")?.value);
  const libere = num(by.get("capital_libere")?.value);
  if (capital > 0 && actions > 0 && nominal > 0 && Math.abs(actions * nominal - capital) > 0.001) {
    issues.push({
      id: "capital-actions",
      title: "Le capital ne correspond pas aux actions",
      detail: `${actions} actions × ${eur(nominal)} = ${eur(actions * nominal)}, mais le capital indiqué est de ${eur(capital)}.`,
      fields: ["capital_montant", "capital_nombre_actions", "capital_valeur_nominale"],
    });
  }
  if (capital > 0 && libere >= 0 && libere < capital / 2) {
    issues.push({
      id: "liberation",
      title: "Moins de la moitié du capital est libérée",
      detail: `${eur(libere)} déposés sur ${eur(capital)} : au moins 50 % doivent l'être à la création.`,
      fields: ["capital_montant", "capital_libere"],
    });
  }

  const handled = new Set([
    "coherence_capital_actions",
    "liberation_capital",
    "justificatif_domiciliation",
    "justificatif_depot_capital",
    "beneficiaire_effectif_disponible",
    "statuts_signes_avant_publication",
    "attestation_parution_avant_depot",
  ]);
  const ruleFields: Record<string, string[]> = {
    capital_minimum: ["capital_montant"],
    president_designe: ["president_nom"],
    coherence_identites: ["prenom", "nom"],
    associe_unique: ["prenom", "nom"],
  };
  for (const r of rules) {
    if (r.status !== "non_conforme" || handled.has(r.code)) continue;
    if (ruleFields[r.code]?.every((n) => by.get(n)?.value)) continue;
    issues.push({ id: `regle-${r.code}`, title: r.description, detail: r.message ?? "", fields: ruleFields[r.code] ?? [] });
  }
  return issues;
}
