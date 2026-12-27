"use client";

import { useEffect, useState } from "react";
import liste from "@/components/espace/liste.module.css";
import styles from "./onglets.module.css";

/** Noms possibles des blocs d'une fiche : la feuille de style les connaît. */
type Bloc = "informations" | "societes" | "clients" | "formalites" | "demandes" | "documents" | "historique";

/**
 * Les onglets d'une fiche. Tout est déjà dans la page : un onglet ne fait que montrer un bloc seul,
 * sans rien redemander au serveur. Chaque bloc porte `data-bloc` ; `data-reserve` le garde pour son onglet.
 */
export function Onglets({ onglets, children }: { onglets: readonly { bloc: Bloc; label: string; nombre?: number }[]; children: React.ReactNode }) {
  const [vue, setVue] = useState<Bloc | "">("");
  // Une adresse peut viser un bloc : « #historique ».
  useEffect(() => {
    const viser = () => {
      const vise = onglets.find(({ bloc }) => `#${bloc}` === window.location.hash)?.bloc;
      if (vise) setVue(vise);
    };
    viser();
    window.addEventListener("hashchange", viser);
    return () => window.removeEventListener("hashchange", viser);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- seulement à l'ouverture de la fiche
  }, []);
  const choisir = (bloc: Bloc | "") => {
    setVue(bloc);
    window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}${bloc ? `#${bloc}` : ""}`);
  };
  return (
    <>
      <div className={`${liste.onglets} ${styles.onglets}`} role="group" aria-label="Contenu de la fiche">
        <button type="button" aria-pressed={vue === ""} onClick={() => choisir("")}>
          Vue d&apos;ensemble
        </button>
        {onglets.map(({ bloc, label, nombre }) => (
          <button key={bloc} type="button" aria-pressed={vue === bloc} onClick={() => choisir(bloc)}>
            {label}
            {nombre ? <small>{nombre}</small> : null}
          </button>
        ))}
      </div>
      <div className={styles.contenu} data-vue={vue}>
        {children}
      </div>
    </>
  );
}
