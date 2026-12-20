"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { SASU_DOCS } from "@/lib/import/guide";
import { ACCEPT, checkFiles, useDirectUpload } from "@/components/cabinet/useDirectUpload";
import Icon from "@/components/v2/Icon";
import { analyseDepotAction, createDossierAction } from "./actions";

const mo = (n: number) => `${(n / 1024 / 1024).toFixed(1).replace(".", ",")} Mo`;

export default function NewDossier() {
  const router = useRouter();
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [phase, setPhase] = useState<"idle" | "envoi" | "analyse">("idle");
  const [drag, setDrag] = useState(false);
  const created = useRef<{ dossierId: string; prefix: string } | null>(null);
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
    if (phase !== "idle") return;
    const problem = checkFiles(files);
    if (problem) return setError(problem);
    const form = new FormData(e.currentTarget);
    setError(null);
    setPhase("envoi");
    try {
      if (!created.current) {
        const r = await createDossierAction({
          societeNom: String(form.get("societe_nom") ?? ""),
          clientEmail: String(form.get("client_email") ?? ""),
          activite: String(form.get("activite") ?? ""),
        });
        if (!r.ok) throw new Error(r.error);
        created.current = { dossierId: r.dossierId, prefix: r.prefix };
      }
      const sent = await upload(created.current.prefix, files);
      setPhase("analyse");
      const res = await analyseDepotAction(created.current.dossierId, sent);
      if (!res.ok) throw new Error(res.error);
      router.push(`/cabinet/dossiers/${created.current.dossierId}/analyse`);
    } catch (err) {
      setPhase("idle");
      setError(err instanceof Error ? err.message : "L'envoi a échoué.");
    }
  }

  const busy = phase !== "idle";
  return (
    <form className="lg-card" onSubmit={submit} style={{ gap: 16 }}>
      <div style={{ display: "grid", gap: 4 }}>
        <h2>Formalité</h2>
        <label className="lg-choice" style={{ cursor: "default" }}>
          <input type="radio" checked readOnly aria-label="Création d'une SASU" />
          <span><b>Création d&apos;une SASU</b><small>Les autres formalités seront ajoutées plus tard.</small></span>
        </label>
      </div>

      <div style={{ display: "grid", gap: 8 }}>
        <h2>Documents utiles</h2>
        <p className="mute">Déposez ce que vous avez, même incomplet : Légalgo indique ce qui manque. Rien à recopier.</p>
        <ul className="lg-docs">
          {SASU_DOCS.map((d) => (
            <li key={d.title}>
              <Icon n="doc" />
              <span className="n" style={{ whiteSpace: "normal" }}>
                {d.title}{d.optional && <small className="mute"> · si disponible</small>}
              </span>
              {d.example && <a href={d.example} download className="lg-link">Exemple</a>}
            </li>
          ))}
        </ul>
      </div>

      <div style={{ display: "grid", gap: 8 }}>
        <h2>Vos fichiers</h2>
        <div
          className={`lg-drop${drag ? " over" : ""}`}
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); add(e.dataTransfer.files); }}
          onClick={() => !busy && input.current?.click()}
          onKeyDown={(e) => { if ((e.key === "Enter" || e.key === " ") && !busy) { e.preventDefault(); input.current?.click(); } }}
          role="button"
          tabIndex={0}
          aria-label="Choisir des fichiers"
        >
          <Icon n="upload" />
          <b>Glissez vos fichiers ou touchez pour choisir</b>
          <span className="mute">PDF, photo, Word, Excel ou ZIP · 25 Mo par fichier · 150 Mo au total</span>
          <input ref={input} type="file" multiple accept={ACCEPT} hidden onChange={(e) => add(e.target.files)} />
        </div>
        {files.length > 0 && (
          <ul className="lg-docs">
            {files.map((f) => (
              <li key={f.name + f.size}>
                <span className="n">{f.name}</span>
                <small className="mute">{mo(f.size)}</small>
                {!busy && <button type="button" className="lg-link" onClick={() => setFiles(files.filter((g) => g !== f))} aria-label={`Retirer ${f.name}`}>Retirer</button>}
              </li>
            ))}
          </ul>
        )}
      </div>

      <details className="fold">
        <summary>Informations facultatives</summary>
        <div style={{ display: "grid", gap: 10 }}>
          <div className="lg-field"><label htmlFor="societe_nom">Nom de la société</label><input id="societe_nom" name="societe_nom" maxLength={120} /></div>
          <div className="lg-field"><label htmlFor="client_email">E-mail du client</label><input id="client_email" name="client_email" type="email" maxLength={254} /></div>
          <div className="lg-field"><label htmlFor="activite">Activité</label><input id="activite" name="activite" maxLength={200} /></div>
        </div>
      </details>

      {error && <p role="alert" className="lg-note bad">{error}</p>}
      {busy && (
        <p role="status" className="mute">
          {phase === "envoi" ? `Envoi des fichiers${progress ? ` (${Math.min(progress.done + 1, progress.total)}/${progress.total})` : ""}…` : "Contrôle des fichiers…"}
        </p>
      )}
      <button type="submit" className="lg-btn primary block" disabled={busy}>
        {busy ? "Analyse en préparation…" : files.length ? "Analyser les documents" : "Créer le dossier sans document"}
      </button>
    </form>
  );
}
