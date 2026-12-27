"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { supprimerFicheAction, type Genre } from "@/app/cabinet/actions";
import { useAction } from "@/components/dossier/use-action";
import styles from "./fiche.module.css";

/** Proposé seulement pour une fiche sans formalité ; la base le vérifie aussi. */
export function SupprimerFiche({ genre, id }: { genre: Genre; id: string }) {
  const { run, pending, error } = useAction();
  const router = useRouter();
  const [sur, setSur] = useState(false);
  return (
    <section data-ensemble>
      {sur ? (
        <div className={styles.saisie}>
          <p>Supprimer cette fiche et ses notes ? Ce choix est définitif.</p>
          <div>
            <button
              type="button"
              className="btn btn2 btnp"
              disabled={pending}
              aria-busy={pending}
              onClick={() =>
                void run(async () => {
                  const resultat = await supprimerFicheAction(genre, id);
                  if (resultat.success) router.replace(genre === "client" ? "/cabinet/clients" : "/cabinet/societes");
                  return resultat;
                })
              }
            >
              Supprimer
            </button>
            <button type="button" className="lien" onClick={() => setSur(false)}>
              Garder
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className="lien" onClick={() => setSur(true)}>
          Supprimer cette fiche
        </button>
      )}
      {error ? (
        <p role="alert" className="erreur">
          {error}
        </p>
      ) : null}
    </section>
  );
}
