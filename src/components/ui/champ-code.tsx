"use client";

import { useState } from "react";

/** Code à six chiffres d'une application du téléphone. */
export function ChampCode({ libelle, erreur }: { libelle: string; erreur: boolean }) {
  const [code, setCode] = useState("");
  return (
    <div>
      <label className="etiquette" htmlFor="code">
        {libelle}
      </label>
      <input
        id="code"
        name="code"
        className="champ"
        inputMode="numeric"
        autoComplete="one-time-code"
        required
        value={code}
        aria-invalid={erreur}
        // Pas de maxLength : il couperait « 123 456 » collé avant que l'espace soit retiré.
        onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
      />
    </div>
  );
}
