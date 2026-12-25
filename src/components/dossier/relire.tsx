"use client";

import { Icone } from "@/components/ui/icone";
import { demanderLecture } from "@/lib/lecture-demande";
import { useAction } from "./use-action";

export function Relire({ documentId, label }: { documentId: string; label: string }) {
  const { run, pending, error } = useAction();
  return (
    <span>
      <button type="button" className="btn btn2 btnp" disabled={pending} aria-busy={pending} onClick={() => void run(() => demanderLecture(documentId))}>
        <Icone nom="arrow-clockwise" />
        {label}
      </button>
      {error ? (
        <span role="alert" className="erreur petit">
          {error}
        </span>
      ) : null}
    </span>
  );
}
