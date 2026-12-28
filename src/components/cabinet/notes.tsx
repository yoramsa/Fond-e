"use client";

import { useState } from "react";
import { noterAction, supprimerNoteAction } from "@/app/cabinet/actions";
import { useAction } from "@/components/dossier/use-action";
import { Icone } from "@/components/ui/icone";
import { formatDate } from "@/lib/format";
import type { Cible, Note } from "@/lib/repertoire";
import { Courte } from "./courte";
import styles from "./fiche.module.css";

/** Notes du cabinet pour lui-même : ni Légalgo, ni le client ne les voient. */
export function Notes({ cible, notes }: { cible: Cible; notes: readonly Note[] }) {
  const { run, ensuite, pending, error } = useAction();
  const [ouvert, setOuvert] = useState(false);
  const [aSupprimer, setASupprimer] = useState<string | null>(null);
  return (
    <section>
      <div className={styles.titre}>
        <h2>
          <Icone nom="lock-simple" titre="Visibles seulement par votre cabinet" />
          Notes privées
        </h2>
        {ouvert ? null : (
          <button type="button" className="lien" aria-label="Écrire une note" onClick={() => setOuvert(true)}>
            <Icone nom="plus" />
            Écrire
          </button>
        )}
      </div>
      <Courte
        className={styles.notes}
        visibles={3}
        lignes={notes.map(({ id, texte, created_at }) => (
          <li key={id}>
            <p>{texte}</p>
            <small>
              {formatDate(created_at)}
              <button type="button" disabled={pending} onClick={() => (aSupprimer === id ? void run(() => supprimerNoteAction(id)) : setASupprimer(id))}>
                {aSupprimer === id ? "Confirmer la suppression" : "Supprimer"}
              </button>
            </small>
          </li>
        ))}
      />
      {ouvert ? (
        <form
          className={styles.saisie}
          onSubmit={(event) => {
            event.preventDefault();
            const texte = String(new FormData(event.currentTarget).get("note") ?? "");
            void run(() => noterAction(cible, texte)).then((ok) => {
              if (ok) ensuite(() => setOuvert(false));
            });
          }}
        >
          <textarea name="note" className="champ" aria-label="Votre note" placeholder="Visible seulement par votre cabinet" maxLength={4000} required autoFocus />
          <div>
            <button type="submit" className="btn btn1 btnp" disabled={pending} aria-busy={pending}>
              Enregistrer
            </button>
            <button type="button" className="lien" onClick={() => setOuvert(false)}>
              Annuler
            </button>
          </div>
        </form>
      ) : null}
      {error ? (
        <p role="alert" className="erreur">
          {error}
        </p>
      ) : null}
    </section>
  );
}
