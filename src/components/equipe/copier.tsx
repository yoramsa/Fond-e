"use client";

import { useEffect, useState } from "react";
import { Icone } from "@/components/ui/icone";

/** Copie un texte et le confirme sur le bouton lui-même, une fois la copie réellement faite. */
export function Copier({ texte, label, className = "btn btn2 btnp" }: { texte: string; label: string; className?: string }) {
  const [etat, setEtat] = useState<"" | "copie" | "echec">("");
  useEffect(() => {
    if (etat !== "copie") return;
    const retour = setTimeout(() => setEtat(""), 2500);
    return () => clearTimeout(retour);
  }, [etat]);
  return (
    <>
      <button
        type="button"
        className={className}
        onClick={() => {
          if (!navigator.clipboard) return setEtat("echec");
          void navigator.clipboard.writeText(texte).then(
            () => setEtat("copie"),
            () => setEtat("echec")
          );
        }}
      >
        <Icone nom={etat === "copie" ? "check" : "copy"} />
        <span aria-live="polite">{etat === "copie" ? "Copié" : label}</span>
      </button>
      {etat === "echec" ? (
        <p role="alert" className="erreur petit">
          Copie refusée par le navigateur. Sélectionnez le texte à la main.
        </p>
      ) : null}
    </>
  );
}
