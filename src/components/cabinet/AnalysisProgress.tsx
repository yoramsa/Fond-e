"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { analyseNextAction } from "@/app/cabinet/(espace)/dossiers/[id]/actions";
import type { DocState } from "@/lib/import/analyze";

const METHOD: Record<string, string> = {
  texte_natif: "Word / Excel",
  pdf_texte: "PDF lu",
  ocr_pdf: "PDF scanné, lu par OCR",
  ocr_image: "Photo lue par OCR",
};

function Row({ d, running }: { d: DocState; running: boolean }) {
  const icon = d.state === "lu" ? "ok" : d.state === "illisible" ? "bad" : running ? "run" : "wait";
  const note =
    d.state === "lu"
      ? `${METHOD[d.method ?? ""] ?? "Lu"}${d.confidence != null && d.method?.startsWith("ocr") ? ` · fiabilité ${Math.round(d.confidence)} %` : ""}`
      : d.state === "illisible"
        ? "Illisible"
        : running
          ? "Lecture en cours…"
          : "En attente";
  return (
    <li>
      <span className={`ic ${icon}`}>{icon === "ok" ? "✓" : icon === "bad" ? "!" : ""}</span>
      <span title={d.name}>{d.name}</span>
      <small>{note}</small>
    </li>
  );
}

/**
 * Lit les PDF et photos du dossier par petits lots et montre l'avancement
 * réel document par document, puis recharge le rapport.
 */
export default function AnalysisProgress({ dossierId, initial }: { dossierId: string; initial: DocState[] }) {
  const router = useRouter();
  const [docs, setDocs] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const started = useRef(Date.now());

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
        if (alive) setError("La lecture a été interrompue (connexion ou délai dépassé). Elle reprendra automatiquement en arrière-plan.");
      }
    })();
    return () => {
      alive = false;
    };
  }, [dossierId, router, attempt]);

  const done = docs.filter((d) => d.state !== "en_attente").length;
  const firstPending = docs.findIndex((d) => d.state === "en_attente");
  return (
    <section className="hero-next" aria-live="polite">
      <p className="kicker">Lecture des documents</p>
      <h2>
        {done} / {docs.length} document{docs.length > 1 ? "s" : ""} lu{done > 1 ? "s" : ""}
      </h2>
      <p className="muted">
        Les PDF sont lus directement ; les scans et photos passent par une reconnaissance de texte (OCR) effectuée sur le serveur de Légalgo, sans service extérieur.
        Comptez quelques secondes par document.
      </p>
      <ol className="doc-progress">
        {docs.map((d, i) => (
          <Row key={d.id} d={d} running={!error && i === firstPending} />
        ))}
      </ol>
      {error && (
        <div className="hero-buttons">
          <p className="cab-error" role="alert">
            {error}
          </p>
          <button
            type="button"
            className="btn sm"
            onClick={() => {
              setError(null);
              started.current = Date.now();
              setAttempt((a) => a + 1);
            }}
          >
            Reprendre la lecture maintenant
          </button>
        </div>
      )}
    </section>
  );
}
