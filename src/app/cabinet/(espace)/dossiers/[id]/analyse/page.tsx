import Link from "next/link";
import { notFound } from "next/navigation";
import SubmitButton from "@/components/cabinet/SubmitButton";
import AddPieces from "@/components/cabinet/AddPieces";
import AnalysisProgress from "@/components/cabinet/AnalysisProgress";
import { documentStates } from "@/lib/import/analyze";
import { createClient } from "@/lib/supabase/server";
import { reconcile } from "@/lib/workflow/engine";
import { pieceLabel } from "@/lib/questionnaire";
import { resolveDossierFields, type ResolvedField } from "@/lib/extract/dossierFields";
import { findIssues } from "@/lib/extract/issues";
import { missingDocuments } from "@/lib/workflow/view";
import { saveFieldsAction } from "../fieldActions";
import { validateTaskAction, depotPrefixAction, addDepotAction, ignorePieceAction } from "../actions";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const PIECE_STATUS: Record<string, string> = { recue: "Reconnu", a_classer: "Type à préciser", quarantaine: "Écarté", doublon: "Doublon", illisible: "Illisible" };

function show(f: ResolvedField) {
  const iso = f.type === "date" && f.value.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;
  if (f.type === "number" && f.name !== "capital_nombre_actions") return `${Number(f.value).toLocaleString("fr-FR")} €`;
  return f.value;
}

function Input({ f, value }: { f: ResolvedField; value?: string }) {
  return (
    <div className={`f ${f.wide ? "wide" : ""}`}>
      <label htmlFor={`${f.name}-in`}>{f.label}</label>
      <input id={`${f.name}-in`} name={f.name} type={f.type ?? "text"} step={f.type === "number" ? "any" : undefined} defaultValue={value ?? f.value} required />
    </div>
  );
}

export default async function AnalysePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const states = await documentStates(supabase, id);
  if (states.some((d) => d.state === "en_attente")) {
    const { data: d } = await supabase.from("dossiers").select("societe_nom").eq("id", id).maybeSingle();
    if (!d) return notFound();
    return (
      <div className="page analyse">
        <Link href={`/cabinet/dossiers/${id}`} className="back">
          ← {d.societe_nom || "Dossier"}
        </Link>
        <header className="page-head">
          <h1>Analyse en cours</h1>
          <p>Vous pouvez quitter cette page : la lecture continue en arrière-plan.</p>
        </header>
        <AnalysisProgress dossierId={id} initial={states} />
      </div>
    );
  }
  await reconcile(supabase, id);
  const here = `/cabinet/dossiers/${id}/analyse`;

  const [resolved, { data: pieces }, { data: ruleRows }, { data: mission }] = await Promise.all([
    resolveDossierFields(supabase, id),
    supabase.from("pieces").select("id, kind, status, original_filename, quarantine_reason, classification_confidence").eq("dossier_id", id).order("created_at"),
    supabase.from("dossier_rule_results").select("status, message, legal_rules!inner(code, description)").eq("dossier_id", id),
    supabase
      .from("dossier_tasks")
      .select("id, status, workflow_task_definitions!inner(code)")
      .eq("dossier_id", id)
      .eq("workflow_task_definitions.code", "t1_verif_lettre_mission")
      .maybeSingle(),
  ]);
  if (!resolved) return notFound();

  const rules = (ruleRows ?? []).map((r) => {
    const rule = r.legal_rules as unknown as { code: string; description: string };
    return { code: rule.code, description: rule.description, status: r.status, message: r.message };
  });
  const { dossier, fields } = resolved;
  const docs = (pieces ?? []).filter((p) => p.status !== "manquante");
  const unreadable = docs.filter((p) => p.status === "illisible");
  const missingDocs = missingDocuments(pieces ?? []);
  const issues = findIssues(fields, rules);
  const inIssue = new Set(issues.flatMap((i) => i.fields));
  const empty = fields.filter((f) => f.origin === "vide" && !inIssue.has(f.name));
  const found = fields.filter((f) => f.origin !== "vide" && !f.conflict);
  const toConfirm = found.filter((f) => f.origin !== "valide" && !inIssue.has(f.name));
  const save = saveFieldsAction.bind(null, id, here);
  const missionPending = mission && mission.status === "bloquee";

  const actionsNeeded = [
    unreadable.length ? `Remplacer ou écarter ${unreadable.length} document(s) illisible(s)` : "",
    missionPending ? "Confirmer que la lettre de mission est signée" : "",
    issues.length ? `Résoudre ${issues.length} incohérence(s)` : "",
    empty.length ? `Compléter ${empty.length} information(s) introuvable(s) dans les documents` : "",
    missingDocs.length ? `Ajouter ${missingDocs.length} document(s) manquant(s)` : "",
    toConfirm.length ? `Confirmer ${toConfirm.length} information(s) lue(s) par Légalgo` : "",
  ].filter(Boolean);

  return (
    <div className="page analyse">
      <Link href={`/cabinet/dossiers/${id}`} className="back">
        ← {dossier.societe_nom || "Dossier"}
      </Link>
      <header className="page-head">
        <h1>Rapport d&apos;analyse</h1>
        <p>Ce que Légalgo a trouvé dans les documents, et ce qu&apos;il vous reste à faire.</p>
      </header>

      <ul className="stats">
        <li>
          <b>{docs.filter((d) => d.status === "recue").length}</b> document(s) reconnu(s)
        </li>
        <li>
          <b>{found.length}</b> information(s) trouvée(s)
        </li>
        <li className={missingDocs.length ? "warn" : ""}>
          <b>{missingDocs.length}</b> document(s) manquant(s)
        </li>
        <li className={issues.length ? "bad" : ""}>
          <b>{issues.length}</b> incohérence(s)
        </li>
      </ul>

      <section className="hero-next">
        <p className="kicker">Actions nécessaires</p>
        {actionsNeeded.length ? (
          <ol className="todo">
            {actionsNeeded.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ol>
        ) : (
          <h2>Tout est en ordre : Légalgo peut continuer.</h2>
        )}
        {missionPending && (
          <div className="hero-buttons">
            <form action={validateTaskAction.bind(null, id, mission!.id, true, undefined)}>
              <SubmitButton pendingText="Enregistrement…">La lettre de mission est signée</SubmitButton>
            </form>
          </div>
        )}
        {!missionPending && !issues.length && !empty.length && toConfirm.length > 0 && (
          <form action={save} className="hero-buttons">
            {toConfirm.map((f) => (
              <input key={f.name} type="hidden" name={f.name} value={f.value} />
            ))}
            <input type="hidden" name="beneficiaire_present" value="1" />
            <input type="hidden" name="beneficiaire_effectif_disponible" value={resolved.beneficiaire === "non" ? "" : "1"} />
            <SubmitButton pendingText="Confirmation, puis Légalgo reprend le dossier…">Tout est juste : confirmer les {toConfirm.length} informations</SubmitButton>
          </form>
        )}
        {!actionsNeeded.length && (
          <div className="hero-buttons">
            <Link href={`/cabinet/dossiers/${id}`} className="btn sm">
              Retour au dossier
            </Link>
          </div>
        )}
      </section>

      {unreadable.length > 0 && (
        <section className="card-block">
          <h2>Documents illisibles</h2>
          <p className="muted">
            <strong>À vous :</strong> Légalgo n&apos;a pas pu lire ces fichiers et n&apos;en a rien déduit. Ajoutez une photo nette ou un PDF à la place, ou écartez-les
            si le dossier n&apos;en a pas besoin.
          </p>
          <ul className="plain-list">
            {unreadable.map((u) => (
              <li key={u.id} className="issue">
                <strong>{u.original_filename}</strong>
                <p>{u.quarantine_reason}</p>
                <form action={ignorePieceAction.bind(null, id, u.id)}>
                  <SubmitButton className="btn sm ghost" pendingText="Mise à l'écart…">
                    Écarter ce document
                  </SubmitButton>
                </form>
              </li>
            ))}
          </ul>
          <AddPieces actions={{ prefix: depotPrefixAction.bind(null, id), add: addDepotAction.bind(null, id) }} label="Ajouter une version lisible" />
        </section>
      )}

      {issues.length > 0 && (
        <section className="card-block">
          <h2>Incohérences</h2>
          <p className="muted">
            <strong>À vous :</strong> les documents ne disent pas la même chose. Choisissez la bonne valeur ; Légalgo reprend le dossier dès que c&apos;est tranché.
          </p>
          {issues.map((issue) => {
            const conflict = issue.choices;
            const f = fields.find((x) => x.name === issue.fields[0]);
            return (
              <form key={issue.id} action={save} className="issue">
                <strong>{issue.title}</strong>
                <p>{issue.detail}</p>
                {conflict && f ? (
                  <fieldset className="choices">
                    <legend>Quelle valeur est la bonne ?</legend>
                    {conflict.map((c) => (
                      <label key={c.value}>
                        <input
                          type="radio"
                          name={c.bundle ? "__bundle" : f.name}
                          value={c.bundle ? JSON.stringify(c.bundle) : c.value}
                          required
                        />{" "}
                        {c.value} <small>({c.sources.join(", ")})</small>
                      </label>
                    ))}
                  </fieldset>
                ) : (
                  <div className="mini-grid">
                    {issue.fields.map((n) => {
                      const field = fields.find((x) => x.name === n);
                      return field ? <Input key={n} f={field} /> : null;
                    })}
                  </div>
                )}
                {issue.fields.length > 0 && <SubmitButton pendingText="Correction enregistrée, nouvelle vérification…">Corriger</SubmitButton>}
              </form>
            );
          })}
        </section>
      )}

      {missingDocs.length > 0 && (
        <section className="card-block">
          <h2>Documents manquants</h2>
          <p className="muted">
            <strong>À vous ou à votre client :</strong> sans ces documents, Légalgo ne peut pas préparer les actes. Déposez-les ici dès que vous les avez.
          </p>
          <ul className="plain-list">
            {missingDocs.map((m) => (
              <li key={m.title}>
                <strong>{m.title}</strong> — {m.why}
              </li>
            ))}
          </ul>
          <AddPieces actions={{ prefix: depotPrefixAction.bind(null, id), add: addDepotAction.bind(null, id) }} label="Ajouter un document" />
        </section>
      )}

      {empty.length > 0 && (
        <section className="card-block">
          <h2>Informations introuvables dans les documents</h2>
          <p className="muted">
            <strong>À vous :</strong> saisissez-les ici, ou ajoutez le document qui les contient.
          </p>
          <form action={save} className="mini-grid">
            {empty.map((f) => (
              <Input key={f.name} f={f} />
            ))}
            <div className="wide">
              <SubmitButton pendingText="Enregistrement…">Enregistrer</SubmitButton>
            </div>
          </form>
        </section>
      )}

      <details className="card-block fold" open={!actionsNeeded.length || (actionsNeeded.length === 1 && toConfirm.length > 0)}>
        <summary>
          <h2>Informations trouvées</h2> <span className="muted">{found.length} · avec le document d&apos;origine</span>
        </summary>
        {found.length === 0 ? (
          <p className="muted">Aucune information n&apos;a pu être lue dans les documents.</p>
        ) : (
          <>
            <ul className="facts">
              {found.map((f) => (
                <li key={f.name}>
                  <span className="k">{f.label}</span>
                  <span className="v">{show(f)}</span>
                  <span className={`src ${f.origin}`}>
                    {f.origin === "valide" ? "Confirmé" : f.hint ?? ""}
                  </span>
                  <details className="fix">
                    <summary>Corriger</summary>
                    <form action={save} className="mini-grid">
                      <Input f={f} />
                      <div className="wide">
                        <SubmitButton pendingText="Enregistrement…">Enregistrer</SubmitButton>
                      </div>
                    </form>
                  </details>
                </li>
              ))}
            </ul>
            {toConfirm.length > 0 && (
              <form action={save} className="confirm-all">
                {toConfirm.map((f) => (
                  <input key={f.name} type="hidden" name={f.name} value={f.value} />
                ))}
                <input type="hidden" name="beneficiaire_present" value="1" />
                <label className="check">
                  <input type="checkbox" name="beneficiaire_effectif_disponible" defaultChecked={resolved.beneficiaire !== "non"} /> Les informations du
                  bénéficiaire effectif sont disponibles
                </label>
                <SubmitButton className="btn" pendingText="Confirmation, puis Légalgo reprend le dossier…">Confirmer les {toConfirm.length} informations lues</SubmitButton>
              </form>
            )}
          </>
        )}
      </details>

      <details className="card-block fold">
        <summary>
          <h2>Documents reçus</h2> <span className="muted">{docs.length}</span>
        </summary>
        <ul className="tasks">
          {docs.map((d) => (
            <li key={d.id}>
              <span>
                {d.original_filename ?? pieceLabel(d.kind)}
                <small className="piece-reason">
                  {d.kind === "projet_statuts" ? "Préparé par Légalgo" : `Reconnu comme : ${pieceLabel(d.kind)}`}
                </small>
              </span>
              <span className={`tag ${d.status}`}>{PIECE_STATUS[d.status] ?? d.status}</span>
              {d.quarantine_reason && <small className="piece-reason">{d.quarantine_reason}</small>}
            </li>
          ))}
        </ul>
      </details>

      <p className="muted small">
        Légalgo lit les PDF, les scans, les photos, et les fichiers Word et Excel. Il ne vérifie pas l&apos;authenticité des documents : c&apos;est au cabinet de le
        faire.
      </p>
    </div>
  );
}
