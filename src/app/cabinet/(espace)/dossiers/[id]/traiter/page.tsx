import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import Icon from "@/components/v2/Icon";
import ChoiceForm from "@/components/v2/ChoiceForm";
import RunButton from "@/components/v2/RunButton";
import AddPieces from "@/components/cabinet/AddPieces";
import { getCabinetSession } from "@/lib/supabase/session";
import { getDossierActions } from "@/lib/v2/dossierActions";
import { nameOf } from "@/lib/v2/format";
import type { FieldInput } from "@/lib/v2/buildActions";
import { saveFieldsAction } from "../fieldActions";
import { triggerTaskAction, depotPrefixAction, addDepotAction } from "../actions";
import { confirmSignatureAction, validateAction, discardAction } from "./actions";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function Inputs({ fields, readOnly = false }: { fields: FieldInput[]; readOnly?: boolean }) {
  return (
    <div style={{ display: "grid", gap: 10 }}>
      {fields.map((f) => (
        <div key={f.name} className="lg-field">
          <label htmlFor={`f-${f.name}`}>{f.label}</label>
          <input id={`f-${f.name}`} name={f.name} type={f.type ?? "text"} step={f.type === "number" ? "any" : undefined} defaultValue={f.value} required readOnly={readOnly} />
          {f.hint && <small className="mute">{f.hint}</small>}
        </div>
      ))}
    </div>
  );
}

export default async function Traiter({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ skip?: string }> }) {
  const [{ id }, { skip = "" }] = await Promise.all([params, searchParams]);
  const { supabase } = await getCabinetSession();
  const info = await getDossierActions(supabase, id);
  if (!info) notFound();
  if (info.analysing) redirect(`/cabinet/dossiers/${id}/analyse`);

  const here = `/cabinet/dossiers/${id}/traiter`;
  const skipped = new Set(skip.split("|").filter(Boolean));
  const all = info.actions;
  const idx = all.findIndex((a) => !skipped.has(a.id));
  const current = idx >= 0 ? all[idx] : null;
  const later = (aid: string) => `${here}?skip=${encodeURIComponent([...skipped, aid].join("|"))}`;

  const { data: pieces } = await supabase.from("pieces").select("id, original_filename").eq("dossier_id", id);
  const links = Object.fromEntries((pieces ?? []).filter((p) => p.original_filename).map((p) => [p.original_filename as string, p.id as string]));
  const save = saveFieldsAction.bind(null, id, here);

  return (
    <div className="lg-page">
      <Link href={`/cabinet/dossiers/${id}`} className="lg-back">
        <Icon n="back" /> {nameOf(info.dossier.name)} · {info.dossier.ref}
      </Link>

      {all.length === 0 && (
        <div className="lg-empty">
          <Icon n="circlecheck" />
          <b>Tout est traité</b>
          <span>Il n&apos;y a plus d&apos;action en attente sur ce dossier. Légalgo poursuit automatiquement.</span>
          <Link href="/cabinet" className="lg-btn primary">Retour à À traiter</Link>
        </div>
      )}

      {all.length > 0 && !current && (
        <div className="lg-empty">
          <b>Les {all.length} action{all.length > 1 ? "s" : ""} restantes sont remises à plus tard</b>
          <span>Elles restent en attente sur ce dossier.</span>
          <Link href={here} className="lg-btn primary">Reprendre</Link>
        </div>
      )}

      {current && (
        <section className="lg-card" aria-live="polite">
          <div style={{ display: "grid", gap: 8 }}>
            <span className="mute">Action {idx + 1} sur {all.length}</span>
            <div className="lg-prog" aria-hidden="true"><i style={{ width: `${((idx + 1) / all.length) * 100}%` }} /></div>
            <h1 style={{ fontSize: "1.25rem" }}>{current.title}</h1>
          </div>

          {current.kind === "conflit" && (
            <>
              <p className="mute">{current.detail}</p>
              <ChoiceForm action={save} choices={current.choices} fields={current.fields} links={links} laterHref={later(current.id)} />
            </>
          )}

          {current.kind === "incoherence" && (
            <form action={save} style={{ display: "grid", gap: 12 }}>
              <p className="mute">{current.detail}</p>
              {current.fields.length > 0 ? <Inputs fields={current.fields} /> : <p className="lg-note warn">Corrigez l&apos;information concernée dans les champs du dossier, puis revenez ici.</p>}
              {current.fields.length > 0 && <button className="lg-btn primary block" type="submit">Enregistrer et continuer</button>}
              <Link href={later(current.id)} className="lg-link" style={{ justifySelf: "center" }}>Traiter plus tard</Link>
            </form>
          )}

          {current.kind === "saisie" && (
            <form action={save} style={{ display: "grid", gap: 12 }}>
              <p className="mute">Ces informations n&apos;ont été trouvées dans aucun document lu. Saisies à la main, elles sont enregistrées comme saisies par le cabinet.</p>
              <Inputs fields={current.fields.map((f) => ({ ...f, value: "" }))} />
              <button className="lg-btn primary block" type="submit">Enregistrer et continuer</button>
              <Link href={later(current.id)} className="lg-link" style={{ justifySelf: "center" }}>Traiter plus tard</Link>
            </form>
          )}

          {current.kind === "confirmer" && (
            <form action={save} style={{ display: "grid", gap: 12 }}>
              <p className="mute">Valeurs lues dans vos documents. Corrigez-les au besoin avant de confirmer.</p>
              <Inputs fields={current.fields} />
              <button className="lg-btn primary block" type="submit">Confirmer et continuer</button>
              <Link href={later(current.id)} className="lg-link" style={{ justifySelf: "center" }}>Traiter plus tard</Link>
            </form>
          )}

          {current.kind === "piece" && (
            <div style={{ display: "grid", gap: 12 }}>
              <p className="mute">{current.why}</p>
              <AddPieces label="Ajouter le document" actions={{ prefix: depotPrefixAction.bind(null, id), add: addDepotAction.bind(null, id) }} />
              <Link href={later(current.id)} className="lg-link" style={{ justifySelf: "center" }}>Traiter plus tard</Link>
            </div>
          )}

          {current.kind === "illisible" && (
            <div style={{ display: "grid", gap: 12 }}>
              <p className="mute">{current.reason ?? "Légalgo n'a pas réussi à lire ce document."} Remplacez-le par un meilleur scan, ou écartez-le s&apos;il n&apos;est pas nécessaire.</p>
              {links[current.filename] && <Link href={`/cabinet/documents?d=${current.pieceId}`} className="lg-link">Voir le document</Link>}
              <AddPieces label="Ajouter un autre document" actions={{ prefix: depotPrefixAction.bind(null, id), add: addDepotAction.bind(null, id) }} />
              <form action={discardAction.bind(null, id, current.pieceId)}>
                <button className="lg-btn block" type="submit">Écarter ce document</button>
              </form>
              <Link href={later(current.id)} className="lg-link" style={{ justifySelf: "center" }}>Traiter plus tard</Link>
            </div>
          )}

          {current.kind === "signature" && (
            <div style={{ display: "grid", gap: 12 }}>
              <p>La lettre de mission du cabinet est-elle signée par le client ?</p>
              <p className="lg-note">Légalgo ne peut pas le vérifier seul. Votre confirmation visuelle est enregistrée avec votre nom et la date ; elle n&apos;est pas une vérification de signature électronique.</p>
              <form action={confirmSignatureAction.bind(null, id, current.taskId)}>
                <button className="lg-btn primary block" type="submit">Oui, elle est signée</button>
              </form>
              <p className="lg-note warn">« Pas encore signée » laisse l&apos;action en attente : le dossier ne passe pas à l&apos;étape suivante tant qu&apos;elle n&apos;est pas confirmée.</p>
              <Link href={later(current.id)} className="lg-btn block">Pas encore signée</Link>
            </div>
          )}

          {current.kind === "valider" && (
            <div style={{ display: "grid", gap: 12 }}>
              <p className="mute">{current.todo}</p>
              <form action={validateAction.bind(null, id, current.taskId)}>
                <button className="lg-btn primary block" type="submit">Valider et continuer</button>
              </form>
              <Link href={later(current.id)} className="lg-link" style={{ justifySelf: "center" }}>Traiter plus tard</Link>
            </div>
          )}

          {current.kind === "lancer" && (
            <div style={{ display: "grid", gap: 12 }}>
              <p className="mute">{current.todo}</p>
              <RunButton run={triggerTaskAction.bind(null, id, current.taskId)} label="Lancer cette étape" pending="Légalgo traite cette étape…" />
              <Link href={later(current.id)} className="lg-link" style={{ justifySelf: "center" }}>Traiter plus tard</Link>
            </div>
          )}

          {current.kind === "echec" && (
            <div style={{ display: "grid", gap: 12 }}>
              <p className="lg-note bad">{current.detail ?? "Cette étape a échoué."}</p>
              <RunButton run={triggerTaskAction.bind(null, id, current.taskId)} label="Réessayer" pending="Nouvelle tentative…" />
              <Link href={later(current.id)} className="lg-link" style={{ justifySelf: "center" }}>Traiter plus tard</Link>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
