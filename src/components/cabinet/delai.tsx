"use client";

import { reglerDelaiAction } from "@/app/cabinet/actions";
import { useAction } from "@/components/dossier/use-action";
import liste from "@/components/espace/liste.module.css";

const CHOIX = [3, 5, 7, 10, 14, 21, 30];

/** Le délai au bout duquel une demande envoyée est signalée sans réponse. Il vaut pour tout le cabinet. */
export function Delai({ jours }: { jours: number }) {
  const { run, pending, error } = useAction();
  const options = CHOIX.includes(jours) ? CHOIX : [...CHOIX, jours].sort((a, b) => a - b);
  return (
    <p className={liste.note}>
      <label>
        Demandes envoyées, sans réponse depuis au moins{" "}
        <select key={jours} defaultValue={jours} disabled={pending} onChange={(event) => void run(() => reglerDelaiAction(Number(event.target.value)))}>
          {options.map((option) => (
            <option key={option} value={option}>
              {option} jours
            </option>
          ))}
        </select>
      </label>
      {error ? <span role="alert" className="erreur"> {error}</span> : null}
    </p>
  );
}
