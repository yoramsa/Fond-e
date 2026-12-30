"use client";

import { useSyncExternalStore } from "react";
import { Copier } from "./copier";
import styles from "./message-fin.module.css";

type Props = { societe: string; siren: string | null; chemin: string; auteur: string; annonce: { texte: string; aFaire: boolean } | null };

const rien = () => () => {};

/** Le message de fin pour le cabinet. Parti par e-mail, il reste à portée ; sinon, l'équipe le copie et l'envoie elle-même. */
export function MessageFin({ societe, siren, chemin, auteur, annonce }: Props) {
  const site = useSyncExternalStore(rien, () => window.location.origin, () => "");
  const texte = `Bonjour,

La société ${societe} est créée${siren ? ` et immatriculée sous le numéro ${siren}` : ""}.

Les documents officiels sont à télécharger dans votre espace Légalgo :
${site}${chemin}

Vous n'avez plus rien à faire : la formalité est terminée.

${auteur}
Légalgo`;
  return (
    <section className={styles.message}>
      <h2>Message pour le cabinet</h2>
      {annonce ? (
        <p role={annonce.aFaire ? "alert" : "status"} className={annonce.aFaire ? "erreur" : "doux"}>
          {annonce.texte}
          {annonce.aFaire ? " Copiez le message et envoyez-le vous-même." : ""}
        </p>
      ) : null}
      <p className={styles.texte}>{texte}</p>
      <Copier texte={texte} label="Copier le message" className={annonce && !annonce.aFaire ? "btn btn2" : "btn btn1"} />
    </section>
  );
}
