"use client";

import shared from "@/app/shared.module.css";
import type { InformationDefinition } from "@/lib/engine/informations";

/** Le champ de saisie adapté à une information. */
export function Champ({
  id,
  type,
  choix,
  valeur,
  onChange,
  label,
}: {
  id: string;
  type: InformationDefinition["type"];
  choix?: readonly string[];
  valeur: string;
  onChange: (valeur: string) => void;
  /** Nom du champ, quand aucune étiquette ne le précède. */
  label?: string;
}) {
  const commun = {
    id,
    "aria-label": label,
    value: valeur,
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
      onChange(event.target.value),
  };
  if (type === "choix") {
    return (
      <select {...commun} className={shared.select}>
        <option value="">Choisir…</option>
        {choix?.map((option) => (
          <option key={option}>{option}</option>
        ))}
      </select>
    );
  }
  if (type === "texte_long") return <textarea {...commun} className={shared.textarea} maxLength={2000} rows={3} />;
  return (
    <input
      {...commun}
      type={type === "date" ? "date" : "text"}
      inputMode={type === "montant" ? "decimal" : type === "entier" ? "numeric" : undefined}
      maxLength={300}
      className={shared.input}
    />
  );
}
