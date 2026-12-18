"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { SASU_DOCS } from "@/lib/import/guide";
import { ACCEPT, checkFiles, useDirectUpload } from "@/components/cabinet/useDirectUpload";
import { analyseDepotAction, createDossierAction } from "./actions";

const FORMALITES = [
  { id: "sasu", title: "Création d'une SASU", text: "Société par actions simplifiée à associé unique.", ready: true },
  { id: "sas", title: "Création d'une SAS", text: "Plusieurs associés.", ready: false },
  { id: "eurl", title: "Création d'une EURL", text: "SARL à associé unique.", ready: false },
  { id: "modif", title: "Modification d'une société", text: "Transfert de siège, changement de dirigeant…", ready: false },
];

const mo = (n: number) => `${(n / 1024 / 1024).toFixed(1).replace(".", ",")} Mo`;

export default function NewDossier() {
  const router = useRouter();
  const [formalite, setFormalite] = useState<string | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [phase, setPhase] = useState<"idle" | "envoi" | "analyse">("idle");
  const [drag, setDrag] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const { progress, upload } = useDirectUpload();

  function add(list: FileList | null) {
    if (!list) return;
    const next = [...files, ...Array.from(list)].filter((f, i, a) => a.findIndex((g) => g.name === f.name && g.size === f.size) === i);
    setError(checkFiles(next));
    setFiles(next);
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const problem = checkFiles(files);
    if (problem) return setError(problem);
    const form = new FormData(e.currentTarget);
    setError(null);
    setPhase("envoi");
    try {
      const created = await createDossierAction({
        societeNom: String(form.get("societe_nom") ?? ""),
        clientEmail: String(form.get("client_email") ?? ""),
        activite: String(form.get("activite") ?? ""),
      });
      if (!created.ok) throw new Error(created.error);
      const sent = await upload(created.prefix, files);
      setPhase("analyse");
      const analysed = await analyseDepotAction(created.dossierId, sent);
      if (!analysed.ok) throw new Error(analysed.error);
      router.push(`/cabinet/dossiers/${created.dossierId}/analyse`);
    } catch (err) {
      setPhase("idle");
      setError(err instanceof Error ? err.message : "L'envoi a échoué.");
    }
  }

  if (!formalite) {
    return (
      <section className="wizard">
        <h2>1. Quelle formalité ?</h2>
        <div className="choice-grid">
          {FORMALITES.map((f) => (
            <button key={f.id} type="button" className="choice" disabled={!f.ready} onClick={() => setFormalite(f.id)}>
              <strong>{f.title}</strong>
              <span>{f.text}</span>
              {!f.ready && <em>Bientôt disponible</em>}
            </button>
          ))}
        </div>
      </section>
    );
  }

  const busy = phase !== "idle";
  return (
    <form className="wizard" onSubmit={submit}>
      <p className="crumb">
        Création d&apos;une SASU ·{" "}
        <button type="button" className="link" onClick={() => setFormalite(null)} disabled={busy}>
          changer
        </button>
      </p>

      <h2>2. Les documents à déposer</h2>
      <p className="muted">
        Déposez ce que vous avez, même si le dossier est incomplet : Légalgo indique ensuite ce qui manque. Vous n&apos;avez rien à recopier : les informations sont
        lues dans les fichiers Word et Excel. Les PDF et photos sont classés, mais leur contenu reste à vérifier par vous.
      </p>
      <ul className="doc-guide">
        {SASU_DOCS.map((d) => (
          <li key={d.title}>
            <div>
              <strong>
                {d.title}
                {d.optional && <span className="facu"> si disponible</span>}
              </strong>
              <span>{d.why}</span>
              <small>Légalgo y lit : {d.read}</small>
            </div>
            {d.example && (
              <a href={d.example} download className="ex">
                Exemple fictif
              </a>
            )}
          </li>
        ))}
      </ul>

      <h2>3. Déposez les fichiers</h2>
      <div
        className={`drop${drag ? " over" : ""}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          add(e.dataTransfer.files);
        }}
        onClick={() => !busy && input.current?.click()}
        role="button"
        tabIndex={0}
      >
        <strong>Glissez les fichiers ici ou touchez pour les choisir</strong>
        <span>Word, Excel, PDF, JPG, PNG ou un ZIP · 25 Mo par fichier · 150 Mo au total</span>
        <input ref={input} type="file" multiple accept={ACCEPT} hidden onChange={(e) => add(e.target.files)} />
      </div>
      {files.length > 0 && (
        <ul className="file-list">
          {files.map((f) => (
            <li key={f.name + f.size}>
              <span>{f.name}</span>
              <small>{mo(f.size)}</small>
              {!busy && (
                <button type="button" className="link" onClick={() => setFiles(files.filter((g) => g !== f))} aria-label={`Retirer ${f.name}`}>
                  Retirer
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      <details className="fold">
        <summary>Informations facultatives</summary>
        <p className="muted">Inutile si elles figurent dans les documents.</p>
        <div className="f">
          <label htmlFor="societe_nom">Nom de la société</label>
          <input id="societe_nom" name="societe_nom" maxLength={120} />
        </div>
        <div className="f">
          <label htmlFor="client_email">E-mail du client</label>
          <input id="client_email" name="client_email" type="email" />
        </div>
        <div className="f">
          <label htmlFor="activite">Activité</label>
          <input id="activite" name="activite" maxLength={200} />
        </div>
      </details>

      {error && (
        <p className="cab-error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="btn" disabled={busy || files.length === 0}>
        {phase === "envoi"
          ? `Envoi sécurisé… ${progress ? `${progress.done}/${progress.total}` : ""}`
          : phase === "analyse"
            ? "Analyse des documents…"
            : "Créer le dossier et analyser"}
      </button>
      <p className="muted small">Les fichiers sont stockés de façon privée, accessibles uniquement aux membres de votre cabinet.</p>
    </form>
  );
}
