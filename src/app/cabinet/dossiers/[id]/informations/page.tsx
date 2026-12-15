import Link from "next/link";
import { notFound } from "next/navigation";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { createClient } from "@/lib/supabase/server";
import { FACT_KEYS } from "@/lib/facts/schema";
import { saveSocieteAction, saveCapitalAction, saveAssocieAction } from "./actions";
import "../../../cabinet.css";

export const dynamic = "force-dynamic";

type Params = { id: string };

export default async function InformationsDossierPage({ params }: { params: Promise<Params> }) {
  const { id } = await params;
  const supabase = await createClient();

  const { data: dossier } = await supabase.from("dossiers").select("id, ref, societe_nom, forme").eq("id", id).maybeSingle();
  if (!dossier) notFound();

  const [{ data: facts }, { data: associe }] = await Promise.all([
    supabase.from("dossier_facts").select("field_key, normalized_value").eq("dossier_id", id),
    supabase.from("associes").select("*").eq("dossier_id", id).eq("position", 0).maybeSingle(),
  ]);

  const f: Record<string, string> = {};
  for (const row of facts ?? []) f[row.field_key] = row.normalized_value ?? "";

  return (
    <>
      <Header />
      <main>
        <div className="wrap">
          <p className="sub">
            <Link href={`/cabinet/dossiers/${id}`}>&larr; Retour au dossier {dossier.ref}</Link>
          </p>
          <h1>Source de données unique — {dossier.societe_nom || dossier.ref}</h1>
          <p className="sub">
            Ces informations alimentent les contrôles de conformité et la génération des actes. Aucune extraction
            automatique de document n&apos;est branchée cette phase (voir <code>ROADMAP.md</code>) : saisissez ou
            corrigez ici ce que les pièces importées indiquent, après les avoir consultées dans l&apos;onglet « Pièces et
            actes » du dossier. Chaque enregistrement relance aussitôt les contrôles de conformité et fait avancer le
            dossier si les conditions sont réunies.
          </p>

          <section className="cab-section">
            <h2>Société et siège</h2>
            <form
              action={async (formData: FormData) => {
                "use server";
                await saveSocieteAction(id, formData);
              }}
              className="cab-import-form"
            >
              <div className="f">
                <label htmlFor="societe_nom">Nom de la société</label>
                <input id="societe_nom" name="societe_nom" type="text" defaultValue={f[FACT_KEYS.SOCIETE_NOM] ?? dossier.societe_nom ?? ""} />
              </div>
              <div className="f">
                <label htmlFor="societe_activite">Activité (objet social)</label>
                <input id="societe_activite" name="societe_activite" type="text" defaultValue={f[FACT_KEYS.SOCIETE_ACTIVITE] ?? ""} />
              </div>
              <div className="f">
                <label htmlFor="siege_adresse">Adresse du siège</label>
                <input id="siege_adresse" name="siege_adresse" type="text" defaultValue={f[FACT_KEYS.SIEGE_ADRESSE] ?? ""} />
              </div>
              <div style={{ display: "flex", gap: 16 }}>
                <div className="f" style={{ flex: 1 }}>
                  <label htmlFor="siege_code_postal">Code postal</label>
                  <input id="siege_code_postal" name="siege_code_postal" type="text" defaultValue={f[FACT_KEYS.SIEGE_CODE_POSTAL] ?? ""} />
                </div>
                <div className="f" style={{ flex: 2 }}>
                  <label htmlFor="siege_ville">Ville</label>
                  <input id="siege_ville" name="siege_ville" type="text" defaultValue={f[FACT_KEYS.SIEGE_VILLE] ?? ""} />
                </div>
              </div>
              <div className="f">
                <label htmlFor="cloture_exercice">Date de clôture d&apos;exercice</label>
                <input id="cloture_exercice" name="cloture_exercice" type="text" placeholder="31 décembre" defaultValue={f[FACT_KEYS.CLOTURE_EXERCICE] ?? ""} />
              </div>
              <button type="submit" className="btn">
                Enregistrer la société et le siège
              </button>
            </form>
          </section>

          <section className="cab-section" style={{ marginTop: 24 }}>
            <h2>Capital</h2>
            <form
              action={async (formData: FormData) => {
                "use server";
                await saveCapitalAction(id, formData);
              }}
              className="cab-import-form"
            >
              <div style={{ display: "flex", gap: 16 }}>
                <div className="f" style={{ flex: 1 }}>
                  <label htmlFor="capital_montant">Capital social (€)</label>
                  <input id="capital_montant" name="capital_montant" type="number" min="0" step="0.01" defaultValue={f[FACT_KEYS.CAPITAL_MONTANT] ?? ""} />
                </div>
                <div className="f" style={{ flex: 1 }}>
                  <label htmlFor="capital_libere">Capital libéré (€)</label>
                  <input id="capital_libere" name="capital_libere" type="number" min="0" step="0.01" defaultValue={f[FACT_KEYS.CAPITAL_LIBERE] ?? ""} />
                </div>
              </div>
              <div style={{ display: "flex", gap: 16 }}>
                <div className="f" style={{ flex: 1 }}>
                  <label htmlFor="capital_nombre_actions">Nombre d&apos;actions</label>
                  <input id="capital_nombre_actions" name="capital_nombre_actions" type="number" min="0" step="1" defaultValue={f[FACT_KEYS.CAPITAL_NOMBRE_ACTIONS] ?? ""} />
                </div>
                <div className="f" style={{ flex: 1 }}>
                  <label htmlFor="capital_valeur_nominale">Valeur nominale par action (€)</label>
                  <input id="capital_valeur_nominale" name="capital_valeur_nominale" type="number" min="0" step="0.01" defaultValue={f[FACT_KEYS.CAPITAL_VALEUR_NOMINALE] ?? ""} />
                </div>
              </div>
              <div className="f">
                <label htmlFor="president_nom">Président désigné</label>
                <input id="president_nom" name="president_nom" type="text" defaultValue={f[FACT_KEYS.PRESIDENT_NOM] ?? ""} />
              </div>
              <div className="f">
                <label>
                  <input type="checkbox" name="beneficiaire_effectif_disponible" defaultChecked={f[FACT_KEYS.BENEFICIAIRE_EFFECTIF_INFOS] === "oui"} style={{ width: "auto", minHeight: 0, marginRight: 8 }} />
                  Informations du bénéficiaire effectif disponibles
                </label>
              </div>
              <button type="submit" className="btn">
                Enregistrer le capital
              </button>
            </form>
          </section>

          <section className="cab-section" style={{ marginTop: 24 }}>
            <h2>Associé unique et président</h2>
            <p className="sub">Périmètre initial : SASU à associé unique, qui est aussi le président (voir <code>ARCHITECTURE.md</code>).</p>
            <form
              action={async (formData: FormData) => {
                "use server";
                await saveAssocieAction(id, formData);
              }}
              className="cab-import-form"
            >
              <div style={{ display: "flex", gap: 16 }}>
                <div className="f" style={{ flex: 1 }}>
                  <label htmlFor="civilite">Civilité</label>
                  <select id="civilite" name="civilite" defaultValue={associe?.civilite ?? "M"}>
                    <option value="M">M.</option>
                    <option value="Mme">Mme</option>
                  </select>
                </div>
                <div className="f" style={{ flex: 2 }}>
                  <label htmlFor="prenom">Prénom</label>
                  <input id="prenom" name="prenom" type="text" defaultValue={associe?.prenom ?? ""} />
                </div>
                <div className="f" style={{ flex: 2 }}>
                  <label htmlFor="nom">Nom</label>
                  <input id="nom" name="nom" type="text" defaultValue={associe?.nom ?? ""} />
                </div>
              </div>
              <div style={{ display: "flex", gap: 16 }}>
                <div className="f" style={{ flex: 1 }}>
                  <label htmlFor="date_naissance">Date de naissance</label>
                  <input id="date_naissance" name="date_naissance" type="date" defaultValue={associe?.date_naissance ?? ""} />
                </div>
                <div className="f" style={{ flex: 1 }}>
                  <label htmlFor="lieu_naissance">Lieu de naissance</label>
                  <input id="lieu_naissance" name="lieu_naissance" type="text" defaultValue={associe?.lieu_naissance ?? ""} />
                </div>
                <div className="f" style={{ flex: 1 }}>
                  <label htmlFor="nationalite">Nationalité</label>
                  <input id="nationalite" name="nationalite" type="text" defaultValue={associe?.nationalite ?? ""} />
                </div>
              </div>
              <div className="f">
                <label htmlFor="adresse">Adresse personnelle</label>
                <input id="adresse" name="adresse" type="text" defaultValue={associe?.adresse ?? ""} />
              </div>
              <div style={{ display: "flex", gap: 16 }}>
                <div className="f" style={{ flex: 1 }}>
                  <label htmlFor="code_postal">Code postal</label>
                  <input id="code_postal" name="code_postal" type="text" defaultValue={associe?.code_postal ?? ""} />
                </div>
                <div className="f" style={{ flex: 2 }}>
                  <label htmlFor="ville">Ville</label>
                  <input id="ville" name="ville" type="text" defaultValue={associe?.ville ?? ""} />
                </div>
                <div className="f" style={{ flex: 1 }}>
                  <label htmlFor="apport_eur">Apport (€)</label>
                  <input id="apport_eur" name="apport_eur" type="number" min="0" step="0.01" defaultValue={associe?.apport_eur ?? ""} />
                </div>
              </div>
              <button type="submit" className="btn">
                Enregistrer l&apos;associé
              </button>
            </form>
          </section>
        </div>
      </main>
      <Footer />
    </>
  );
}
