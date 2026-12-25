"use client";

import { Icone } from "@/components/ui/icone";
import type { InformationDefinition } from "@/lib/engine/informations";
import { iconeChoix } from "./titres";
import styles from "./champ.module.css";

type Props = {
  id: string;
  type: InformationDefinition["type"];
  choix?: readonly string[];
  valeur: string;
  onChange: (valeur: string) => void;
  /** Nom du champ, quand aucune étiquette ne le précède. */
  label?: string;
  invalide?: boolean;
  decritPar?: string;
  /** Les choix en grands boutons, une question par écran. */
  grand?: boolean;
};

/** Le champ de saisie adapté à une information. */
export function Champ({ id, type, choix, valeur, onChange, label, invalide, decritPar, grand }: Props) {
  if (type === "choix" && grand) {
    return (
      <fieldset className={styles.choix} aria-label={label}>
        {choix?.map((option) => {
          const icone = iconeChoix(option);
          return (
            <label key={option} className={styles.option}>
              <input type="radio" name={id} value={option} checked={valeur === option} onChange={() => onChange(option)} />
              {icone ? <Icone nom={icone} /> : null}
              <span>{option}</span>
              <Icone nom="check-bold" className={styles.coche} />
            </label>
          );
        })}
      </fieldset>
    );
  }
  const commun = {
    id,
    "aria-label": label,
    "aria-invalid": invalide || undefined,
    "aria-describedby": decritPar,
    value: valeur,
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
      onChange(event.target.value),
    className: "champ",
  };
  if (type === "choix") {
    return (
      <select {...commun}>
        <option value="">Choisir…</option>
        {choix?.map((option) => (
          <option key={option}>{option}</option>
        ))}
      </select>
    );
  }
  if (type === "texte_long") return <textarea {...commun} maxLength={2000} rows={grand ? 5 : 3} />;
  const champ = (
    <input
      {...commun}
      type={type === "date" ? "date" : "text"}
      inputMode={type === "montant" ? "decimal" : type === "entier" ? "numeric" : undefined}
      autoComplete={type === "adresse" ? "street-address" : "off"}
      maxLength={300}
    />
  );
  return type === "montant" ? <span className={styles.montant}>{champ}</span> : champ;
}
