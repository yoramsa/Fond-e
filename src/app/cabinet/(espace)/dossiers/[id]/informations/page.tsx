import Link from "next/link";
import { notFound } from "next/navigation";
import SubmitButton from "@/components/cabinet/SubmitButton";
import { createClient } from "@/lib/supabase/server";
import { FACT_KEYS } from "@/lib/facts/schema";
import { ASSOCIE_KEYS, type Proposal } from "@/lib/extract/fields";
import { loadProposals } from "@/lib/extract/load";
import { saveInformationsAction } from "./actions";

export const dynamic = "force-dynamic";

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();

type Field = { name: string; label: string; key?: string; type?: string; derived?: string; wide?: boolean };
type Resolved = { value: string; origin: "valide" | "piece" | "deduit" | "vide"; hint?: string; conflict?: Proposal["conflict"] };

const GROUPS: { title: string; fields: Field[] }[] = [
  {
    title: "Société et siège",
    fields: [
      { name: "societe_nom", label: "Nom de la société", key: FACT_KEYS.SOCIETE_NOM, wide: true },
      { name: "societe_activite", label: "Activité", key: FACT_KEYS.SOCIETE_ACTIVITE, wide: true },
      { name: "siege_adresse", label: "Adresse du siège", key: FACT_KEYS.SIEGE_ADRESSE, wide: true },
      { name: "siege_code_postal", label: "Code postal", key: FACT_KEYS.SIEGE_CODE_POSTAL },
      { name: "siege_ville", label: "Ville", key: FACT_KEYS.SIEGE_VILLE },
      { name: "cloture_exercice", label: "Clôture de l'exercice", key: FACT_KEYS.CLOTURE_EXERCICE },
    ],
  },
  {
    title: "Capital",
    fields: [
      { name: "capital_montant", label: "Capital social (€)", key: FACT_KEYS.CAPITAL_MONTANT, type: "number" },
      { name: "capital_libere", label: "Capital libéré (€)", key: FACT_KEYS.CAPITAL_LIBERE, type: "number" },
      { name: "capital_nombre_actions", label: "Nombre d'actions", key: FACT_KEYS.CAPITAL_NOMBRE_ACTIONS, type: "number" },
      { name: "capital_valeur_nominale", label: "Valeur nominale (€)", key: FACT_KEYS.CAPITAL_VALEUR_NOMINALE, type: "number" },
    ],
  },
  {
    title: "Associé unique et président",
    fields: [
      { name: "prenom", label: "Prénom", key: ASSOCIE_KEYS.PRENOM },
      { name: "nom", label: "Nom", key: ASSOCIE_KEYS.NOM },
      { name: "date_naissance", label: "Date de naissance", key: ASSOCIE_KEYS.NAISSANCE_DATE, type: "date" },
      { name: "lieu_naissance", label: "Lieu de naissance", key: ASSOCIE_KEYS.NAISSANCE_LIEU },
      { name: "nationalite", label: "Nationalité", key: ASSOCIE_KEYS.NATIONALITE },
      { name: "adresse", label: "Adresse personnelle", wide: true },
      { name: "code_postal", label: "Code postal" },
      { name: "ville", label: "Ville" },
      { name: "apport_eur", label: "Apport (€)", type: "number" },
      { name: "president_nom", label: "Président", key: FACT_KEYS.PRESIDENT_NOM },
    ],
  },
];

export default async function InformationsDossierPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();

  const { data: dossier } = await supabase.from("dossiers").select("id, ref, societe_nom, nature").eq("id", id).maybeSingle();
  if (!dossier) notFound();

  const [{ data: facts }, { data: associe }, proposals] = await Promise.all([
    supabase.from("dossier_facts").select("field_key, normalized_value, validation_status").eq("dossier_id", id),
    supabase.from("associes").select("*").eq("dossier_id", id).eq("position", 0).maybeSingle(),
    loadProposals(supabase, id),
  ]);

  const valid = new Map((facts ?? []).filter((f) => f.validation_status === "valide").map((f) => [f.field_key, f.normalized_value ?? ""]));
  const associeValue: Record<string, unknown> = {
    prenom: associe?.prenom,
    nom: associe?.nom,
    date_naissance: associe?.date_naissance,
    lieu_naissance: associe?.lieu_naissance,
    nationalite: associe?.nationalite,
    adresse: associe?.adresse,
    code_postal: associe?.code_postal,
    ville: associe?.ville,
    apport_eur: associe?.apport_eur,
  };

  const full = proposals.get(ASSOCIE_KEYS.NOM_COMPLET)?.value ?? proposals.get(FACT_KEYS.PRESIDENT_NOM)?.value ?? "";
  const resolved = new Map<string, Resolved>();
  const resolve = (f: Field): Resolved => {
    const saved = f.name in associeValue ? associeValue[f.name] : f.key ? valid.get(f.key) : undefined;
    if (saved !== undefined && saved !== null && String(saved).trim() !== "") return { value: String(saved), origin: "valide" };
    const p = f.key ? proposals.get(f.key) : undefined;
    const created = (dossier.societe_nom ?? "").trim();
    if (f.name === "societe_nom" && p && created && fold(p.value) !== fold(created)) {
      return { value: "", origin: "piece", conflict: [{ value: created, sources: ["création du dossier"] }, ...(p.conflict.length ? p.conflict : [{ value: p.value, sources: p.sources }])] };
    }
    if (p?.conflict.length) return { value: "", origin: "piece", conflict: p.conflict };
    if (p) return { value: p.value, origin: "piece", hint: `Trouvé dans ${p.sources.join(", ")}` };
    const got = (name: string) => resolved.get(name)?.value ?? "";
    const derived: Record<string, string> = {
      societe_nom: dossier.societe_nom ?? "",
      societe_activite: dossier.nature ?? "",
      cloture_exercice: "31 décembre",
      prenom: full.split(" ")[0] ?? "",
      nom: full.split(" ").slice(1).join(" "),
      apport_eur: got("capital_montant"),
      president_nom: `${got("prenom")} ${got("nom")}`.trim(),
      capital_nombre_actions:
        got("capital_montant") && got("capital_valeur_nominale") ? String(Number(got("capital_montant")) / Number(got("capital_valeur_nominale"))) : "",
    };
    const reasons: Record<string, string> = {
      societe_nom: "Saisi à la création du dossier",
      societe_activite: "Saisi à la création du dossier",
      cloture_exercice: "Valeur habituelle, à confirmer",
      prenom: "Lu dans la fiche client",
      nom: "Lu dans la fiche client",
      apport_eur: "Associé unique : apport égal au capital",
      president_nom: "Associé unique : président",
      capital_nombre_actions: "Capital ÷ valeur nominale",
    };
    const value = derived[f.name];
    return value ? { value, origin: "deduit", hint: reasons[f.name] } : { value: "", origin: "vide" };
  };
  for (let pass = 0; pass < 2; pass++) for (const g of GROUPS) for (const f of g.fields) resolved.set(f.name, resolve(f));

  const all = GROUPS.flatMap((g) => g.fields);
  const conflicts = all.filter((f) => resolved.get(f.name)?.conflict);
  const missing = all.filter((f) => resolved.get(f.name)?.origin === "vide");
  const toCheck = all.filter((f) => ["piece", "deduit"].includes(resolved.get(f.name)!.origin) && !resolved.get(f.name)!.conflict);
  const beneficiaire = valid.get(FACT_KEYS.BENEFICIAIRE_EFFECTIF_INFOS);

  return (
    <div className="page">
      <Link href={`/cabinet/dossiers/${id}`} className="back">
        ← {dossier.societe_nom || dossier.ref}
      </Link>
      <header className="page-head">
        <h1>Informations du dossier</h1>
        <p>Légalgo a prérempli ce qu&apos;il a lu dans les pièces Word et Excel. Vérifiez, complétez, puis validez.</p>
      </header>

      {(conflicts.length > 0 || missing.length > 0 || toCheck.length > 0) && (
        <section className="blockers">
          <ul>
            {conflicts.map((f) => (
              <li key={f.name}>
                <strong>{f.label} : valeurs différentes, à choisir</strong>
                <span>{resolved.get(f.name)!.conflict!.map((c) => `${c.value} (${c.sources.join(", ")})`).join(" ou ")}</span>
              </li>
            ))}
            {missing.length > 0 && (
              <li>
                <strong>À compléter</strong>
                <span>{missing.map((f) => f.label).join(", ")}</span>
              </li>
            )}
            {toCheck.length > 0 && (
              <li>
                <strong>{toCheck.length} information(s) préremplie(s) à vérifier</strong>
                <span>Surlignées en jaune ci-dessous.</span>
              </li>
            )}
          </ul>
        </section>
      )}

      <form action={saveInformationsAction.bind(null, id)} className="info-form">
        {GROUPS.map((g) => (
          <fieldset key={g.title}>
            <legend>{g.title}</legend>
            {g.title.startsWith("Associé") && (
              <div className="f">
                <label htmlFor="civilite">Civilité</label>
                <select id="civilite" name="civilite" defaultValue={associe?.civilite ?? "M"}>
                  <option value="M">M.</option>
                  <option value="Mme">Mme</option>
                </select>
              </div>
            )}
            {g.fields.map((f) => {
              const r = resolved.get(f.name)!;
              const state = r.conflict ? "conflict" : r.origin === "piece" || r.origin === "deduit" ? "proposed" : r.origin === "vide" ? "empty" : "";
              return (
                <div key={f.name} className={`f ${state} ${f.wide ? "wide" : ""}`}>
                  <label htmlFor={f.name}>{f.label}</label>
                  <input
                    id={f.name}
                    name={f.name}
                    type={f.type ?? "text"}
                    step={f.type === "number" ? "any" : undefined}
                    defaultValue={r.value}
                    list={r.conflict ? `${f.name}-choix` : undefined}
                    placeholder={r.conflict ? `Choisir : ${r.conflict.map((c) => c.value).join(" ou ")}` : undefined}
                  />
                  {r.conflict && (
                    <datalist id={`${f.name}-choix`}>
                      {r.conflict.map((c) => (
                        <option key={c.value} value={c.value} />
                      ))}
                    </datalist>
                  )}
                  {r.hint && <small>{r.hint}</small>}
                </div>
              );
            })}
            {g.title === "Capital" && (
              <label className="check wide">
                <input type="checkbox" name="beneficiaire_effectif_disponible" defaultChecked={beneficiaire !== "non"} />
                Informations du bénéficiaire effectif disponibles
              </label>
            )}
          </fieldset>
        ))}
        <div className="info-submit">
          <SubmitButton className="btn">Valider et continuer</SubmitButton>
        </div>
      </form>
    </div>
  );
}
