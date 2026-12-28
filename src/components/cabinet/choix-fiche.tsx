"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { chercherFichesAction, type FicheTrouvee, type Genre } from "@/app/cabinet/actions";
import { adresse } from "@/components/espace/pagination";
import { Icone } from "@/components/ui/icone";
import styles from "./choix-fiche.module.css";

const NOMS = {
  client: { label: "Client", tous: "Tous les clients", chercher: "Chercher un client", rien: "Aucun client trouvé." },
  societe: { label: "Société", tous: "Toutes les sociétés", chercher: "Chercher une société", rien: "Aucune société trouvée." },
} as const;

/** Un filtre par fiche. Avec des centaines de fiches, on tape un nom ; rien n'est demandé tant qu'il est fermé. */
export function ChoixFiche({ genre, choisie }: { genre: Genre; /** Nom de la fiche déjà choisie. */ choisie?: string }) {
  const { label, tous, chercher, rien } = NOMS[genre];
  const router = useRouter();
  const filtres = useSearchParams();
  const [enCours, lancer] = useTransition();
  const [fiches, setFiches] = useState<FicheTrouvee[] | null>(null);
  const [ouvert, setOuvert] = useState(false);
  const boite = useRef<HTMLDivElement>(null);
  const bouton = useRef<HTMLButtonElement>(null);
  const attente = useRef<ReturnType<typeof setTimeout>>(undefined);
  const derniere = useRef("");

  useEffect(() => {
    if (!ouvert) return;
    const dehors = (event: PointerEvent) => !boite.current?.contains(event.target as Node) && setOuvert(false);
    document.addEventListener("pointerdown", dehors);
    return () => document.removeEventListener("pointerdown", dehors);
  }, [ouvert]);

  const lire = (recherche: string) => {
    derniere.current = recherche;
    void chercherFichesAction(genre, recherche).then(
      (recues) => derniere.current === recherche && setFiches(recues),
      () => setFiches([])
    );
  };
  const fermer = () => {
    setOuvert(false);
    bouton.current?.focus();
  };
  const choisir = (id: string | undefined) => {
    fermer();
    lancer(() => router.replace(adresse("/cabinet/documents", { ...Object.fromEntries(filtres), [genre]: id, page: undefined }), { scroll: false }));
  };

  return (
    <div
      ref={boite}
      className={styles.choix}
      onKeyDown={(event) => {
        if (event.key === "Escape" && ouvert) fermer();
      }}
    >
      <button
        ref={bouton}
        type="button"
        className={choisie ? styles.actif : undefined}
        aria-expanded={ouvert}
        aria-label={choisie ? `${label} : ${choisie}` : label}
        aria-busy={enCours}
        onClick={() => {
          setOuvert(!ouvert);
          if (!ouvert) lire("");
        }}
      >
        <span className="coupe">{choisie ?? label}</span>
      </button>
      {ouvert ? (
        <div className={styles.panneau}>
          <label>
            <Icone nom="magnifying-glass" />
            <input
              type="search"
              placeholder={chercher}
              aria-label={chercher}
              autoComplete="off"
              maxLength={100}
              autoFocus
              onChange={(event) => {
                const recherche = event.target.value;
                clearTimeout(attente.current);
                attente.current = setTimeout(() => lire(recherche), 250);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") event.preventDefault();
              }}
            />
          </label>
          <ul aria-busy={fiches === null}>
            {choisie ? (
              <li>
                <button type="button" onClick={() => choisir(undefined)}>
                  <b>{tous}</b>
                </button>
              </li>
            ) : null}
            {fiches?.map(({ id, nom, detail }) => (
              <li key={id}>
                <button type="button" onClick={() => choisir(id)}>
                  <b className="coupe">{nom}</b>
                  {detail ? <small className="coupe">{detail}</small> : null}
                </button>
              </li>
            ))}
          </ul>
          {fiches?.length === 0 ? <p className="doux petit">{rien}</p> : null}
        </div>
      ) : null}
    </div>
  );
}
