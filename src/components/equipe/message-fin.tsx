"use client";

import { useSyncExternalStore } from "react";
import { Copier } from "./copier";
import styles from "./message-fin.module.css";

type Props = { societe: string; siren: string | null; chemin: string; auteur: string };

const rien = () => () => {};

/** Le message de fin pour le cabinet. L'équipe le copie et l'envoie elle-même : aucun e-mail ne part d'ici. */
export function MessageFin({ societe, siren, chemin, auteur }: Props) {
  const site = useSyncExternalStore(rien, () => window.location.origin, () => "");
  const texte = `Bonjour,

La société ${societe} est créée${siren ? ` et immatriculée sous le numéro ${siren}` : ""}.

Le Kbis et les statuts signés sont à télécharger dans votre espace Légalgo :
${site}${chemin}

Vous n'avez rien à faire pour l'instant. Il nous reste la livraison et la facturation.

${auteur}
Légalgo`;
  return (
    <section className={styles.message}>
      <h2>Message pour le cabinet</h2>
      <p className={styles.texte}>{texte}</p>
      <Copier texte={texte} label="Copier le message" className="btn btn1" />
    </section>
  );
}
