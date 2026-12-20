"use client";

import { useState } from "react";
import Link from "next/link";
import type { ChoiceOption, FieldInput } from "@/lib/v2/buildActions";

type Props = { action: (formData: FormData) => void | Promise<void>; choices: ChoiceOption[]; fields: FieldInput[]; links: Record<string, string>; laterHref: string };

export default function ChoiceForm({ action, choices, fields, links, laterHref }: Props) {
  const [pick, setPick] = useState<number | "autre" | null>(null);
  const [manual, setManual] = useState<Record<string, string>>({});
  const manualOk = fields.length > 0 && fields.every((f) => (manual[f.name] ?? "").trim() !== "");
  const ready = pick !== null && (pick !== "autre" || manualOk);
  const chosen = typeof pick === "number" ? choices[pick] : null;
  return (
    <form action={action} style={{ display: "grid", gap: 10 }}>
      <fieldset style={{ border: 0, padding: 0, margin: 0, display: "grid", gap: 10 }}>
        <legend className="mute" style={{ marginBottom: 8 }}>Choisissez la valeur à retenir</legend>
        {choices.map((c, i) => (
          <label key={i} className="lg-choice">
            <input type="radio" name="__pick" checked={pick === i} onChange={() => setPick(i)} />
            <span style={{ display: "grid", gap: 4 }}>
              <b>{c.value}</b>
              <small>{c.sources.join(", ")}</small>
              {c.sources.map((s) => links[s] && (
                <Link key={s} href={`/cabinet/documents?d=${links[s]}`} className="lg-link" style={{ minHeight: 32 }}>
                  Voir le document
                </Link>
              ))}
            </span>
          </label>
        ))}
        <label className="lg-choice">
          <input type="radio" name="__pick" checked={pick === "autre"} onChange={() => setPick("autre")} />
          <span>
            <b>Saisir une autre valeur</b>
            <small>La valeur saisie sera enregistrée comme saisie par le cabinet.</small>
          </span>
        </label>
      </fieldset>
      {pick === "autre" &&
        fields.map((f) => (
          <div key={f.name} className="lg-field">
            <label htmlFor={`m-${f.name}`}>{f.label}</label>
            <input id={`m-${f.name}`} name={f.name} type={f.type ?? "text"} step={f.type === "number" ? "any" : undefined} value={manual[f.name] ?? ""} onChange={(e) => setManual({ ...manual, [f.name]: e.target.value })} required />
          </div>
        ))}
      {chosen?.bundle && <input type="hidden" name="__bundle" value={JSON.stringify(chosen.bundle)} />}
      {chosen && !chosen.bundle && fields[0] && <input type="hidden" name={fields[0].name} value={chosen.value} />}
      <button type="submit" className="lg-btn primary block" disabled={!ready}>
        Confirmer et continuer
      </button>
      <Link href={laterHref} className="lg-link" style={{ justifySelf: "center" }}>
        Traiter plus tard
      </Link>
    </form>
  );
}
