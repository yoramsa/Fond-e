"use client";

import { PageSimple } from "@/components/ui/page-simple";

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  const reference = error instanceof Error && "digest" in error ? String(error.digest) : null;
  return (
    <PageSimple icone="wifi-slash" titre="Impossible d'afficher cette page">
      <p>Le service n&apos;a pas répondu. Vos données enregistrées ne sont pas affectées.</p>
      <button type="button" className="btn btn1" onClick={() => retry()}>
        Réessayer
      </button>
      {reference ? <p className="petit">Référence à donner si cela se répète : {reference}</p> : null}
    </PageSimple>
  );
}
