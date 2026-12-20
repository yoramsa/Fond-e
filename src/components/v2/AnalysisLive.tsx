"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { analyseNextAction } from "@/app/cabinet/(espace)/dossiers/[id]/actions";
import type { DocState } from "@/lib/import/analyze";
import Icon from "./Icon";
import Ring from "./Ring";

const METHOD: Record<string, string> = { texte_natif: "Word / Excel lu", pdf_texte: "PDF lu", ocr_pdf: "PDF scanné lu (OCR)", ocr_image: "Photo lue (OCR)" };

export default function AnalysisLive({ dossierId, initial }: { dossierId: string; initial: DocState[] }) {
  const router = useRouter();
  const [docs, setDocs] = useState(initial);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        for (;;) {
          const r = await analyseNextAction(dossierId);
          if (!alive) return;
          setDocs(r.docs);
          if (r.remaining === 0) {
            router.refresh();
            return;
          }
        }
      } catch {
        if (alive) setError(true);
      }
    })();
    return () => {
      alive = false;
    };
  }, [dossierId, router, attempt]);

  const read = docs.filter((d) => d.state !== "en_attente").length;
  const first = docs.findIndex((d) => d.state === "en_attente");
  return (
    <section className="lg-card" aria-live="polite" style={{ justifyItems: "center", textAlign: "center" }}>
      <Ring state={error ? "err" : "run"} />
      <h1 style={{ fontSize: "1.25rem" }}>{error ? "La lecture a été interrompue" : "Analyse en cours"}</h1>
      <p className="mute">
        {read} document{read > 1 ? "s" : ""} sur {docs.length} {read > 1 ? "lus" : "lu"}. {error ? "Elle reprendra en arrière-plan ; vous pouvez aussi la relancer." : "Vous pouvez quitter cette page, la lecture continue en arrière-plan."}
      </p>
      <ul className="lg-docs" style={{ width: "100%", textAlign: "left" }}>
        {docs.map((d, i) => (
          <li key={d.id}>
            <span className={`lg-dot ${d.state === "lu" ? "" : d.state === "illisible" ? "bad" : i === first && !error ? "proc" : "grey"}`} />
            <span className="n" title={d.name}>{d.name}</span>
            <small className="mute">
              {d.state === "lu" ? METHOD[d.method ?? ""] ?? "Lu" : d.state === "illisible" ? "Illisible" : i === first && !error ? "Lecture en cours" : "En attente"}
            </small>
          </li>
        ))}
      </ul>
      {error && (
        <button className="lg-btn primary" type="button" onClick={() => { setError(false); setAttempt((a) => a + 1); }}>
          <Icon n="check" /> Reprendre la lecture
        </button>
      )}
    </section>
  );
}
