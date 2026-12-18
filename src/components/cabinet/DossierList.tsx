"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { DossierRow } from "@/lib/workflow/view";
import { present, actorLabel } from "@/lib/workflow/presentation";
import Progress from "./Progress";

const FILTERS = [
  { id: "tous", label: "Tous", test: () => true },
  { id: "a-traiter", label: "À vous", test: (r: DossierRow) => !r.done && r.next !== null && present(r.next.code).actor === "cabinet" },
  { id: "termines", label: "Terminés", test: (r: DossierRow) => r.done },
] as const;

function Status({ row }: { row: DossierRow }) {
  if (row.done) return <span className="tag done">Préparation terminée</span>;
  if (row.next?.need === "echec") return <span className="tag echec">Erreur</span>;
  if (row.next) {
    const mine = present(row.next.code).actor === "cabinet";
    return <span className={`tag ${mine ? "valider" : "a_faire"}`}>{mine ? "À vous" : `Attend : ${actorLabel(row.next.code)}`}</span>;
  }
  return <span className="tag en_cours">Légalgo y travaille</span>;
}

export default function DossierList({ rows, initialFilter, initialId }: { rows: DossierRow[]; initialFilter?: string; initialId?: string }) {
  const [filter, setFilter] = useState(FILTERS.find((f) => f.id === initialFilter)?.id ?? "tous");
  const [selectedId, setSelectedId] = useState<string | null>(initialId ?? null);
  const visible = rows.filter(FILTERS.find((f) => f.id === filter)!.test);
  const selected = rows.find((r) => r.id === selectedId) ?? null;

  // Le filtre et le dossier consulté restent dans l'adresse : « retour » les restaure.
  useEffect(() => {
    const params = new URLSearchParams();
    if (filter !== "tous") params.set("f", filter);
    if (selectedId) params.set("d", selectedId);
    const query = params.toString();
    window.history.replaceState(null, "", query ? `?${query}` : window.location.pathname);
  }, [filter, selectedId]);

  useEffect(() => {
    const close = (e: KeyboardEvent) => e.key === "Escape" && setSelectedId(null);
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, []);

  return (
    <>
      <div className="filters" role="group" aria-label="Filtrer les dossiers">
        {FILTERS.map((f) => (
          <button key={f.id} type="button" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
            {f.label} <span>{rows.filter(f.test).length}</span>
          </button>
        ))}
      </div>

      <div className="split">
        <ul className="rows dossier-rows">
          {visible.map((r) => (
            <li key={r.id}>
              <button type="button" className="row" aria-pressed={r.id === selectedId} onClick={() => setSelectedId(r.id)}>
                <span className="row-main">
                  <strong>{r.name}</strong>
                  <span>
                    {r.ref}
                    {r.stepTitle ? ` · ${r.stepTitle}` : ""}
                  </span>
                </span>
                <Progress current={r.stepPosition} count={r.stepCount} done={r.done} />
                <Status row={r} />
              </button>
            </li>
          ))}
          {visible.length === 0 && <li className="muted empty">Aucun dossier dans ce filtre.</li>}
        </ul>

        <aside className={`peek${selected ? " open" : ""}`} aria-label="Aperçu du dossier">
          {selected ? (
            <>
              <button type="button" className="peek-close" onClick={() => setSelectedId(null)} aria-label="Fermer l'aperçu">
                ×
              </button>
              <h2>{selected.name}</h2>
              <p className="muted">
                {selected.ref} · {selected.forme ?? "—"} · {selected.mode === "autonome" ? "Autonome" : "Assisté"}
              </p>
              <Progress current={selected.stepPosition} count={selected.stepCount} done={selected.done} />
              <p>
                <strong>{selected.done ? "Préparation terminée" : selected.stepTitle}</strong>
              </p>
              {selected.next && (
                <div className="peek-next">
                  <span className="kicker">À faire maintenant</span>
                  <strong>{present(selected.next.code).todo}</strong>
                  <span>{actorLabel(selected.next.code)}</span>
                </div>
              )}
              {(selected.blockingRules > 0 || selected.missingPieces > 0) && (
                <p className="alert">
                  {[
                    selected.blockingRules > 0 && `${selected.blockingRules} point(s) bloquant(s)`,
                    selected.missingPieces > 0 && `${selected.missingPieces} document(s) manquant(s)`,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              )}
              <Link className="btn" href={`/cabinet/dossiers/${selected.id}`}>
                Ouvrir le dossier
              </Link>
            </>
          ) : (
            <p className="muted">Sélectionnez un dossier pour le consulter sans quitter la liste.</p>
          )}
        </aside>
      </div>
    </>
  );
}
