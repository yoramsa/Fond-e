import type { Metadata } from "next";
import shared from "@/app/shared.module.css";
import { SuiviLecture } from "@/components/dossier/suivi-lecture";
import { evaluer } from "@/lib/dossiers";
import { afficherElements, suivreElements } from "@/lib/engine/demandes";
import { formaliteLabel } from "@/lib/engine/formalites";
import { ouvrirPortail, type Portail } from "@/lib/portail";
import { FormulaireClient } from "./formulaire";
import styles from "./page.module.css";

export const metadata: Metadata = {
  title: "Votre formalité — Légalgo",
  robots: { index: false, follow: false },
  // Le lien ne doit pas partir vers un autre site.
  referrer: "same-origin",
};

const FERME: Record<Exclude<Portail["etat"], "ouvert">, { titre: string; texte: string }> = {
  introuvable: { titre: "Lien non valable", texte: "Ce lien n'existe pas ou a été remplacé par un plus récent." },
  expire: { titre: "Lien expiré", texte: "Ce lien n'est plus valable." },
  suspendu: { titre: "Accès suspendu", texte: "Votre cabinet s'occupe directement de la suite de votre dossier." },
};

function Cadre({ children }: { children: React.ReactNode }) {
  return (
    <main className={styles.page}>
      <div className={shared.brand}>
        <span className={shared.brandMark}>L</span>
        <span className={shared.brandName}>Légalgo</span>
      </div>
      {children}
    </main>
  );
}

export default async function PortailPage({ params }: { params: Promise<{ jeton: string }> }) {
  const { jeton } = await params;
  const ouvert = await ouvrirPortail(jeton);
  if (ouvert.etat !== "ouvert") {
    const { titre, texte } = FERME[ouvert.etat];
    return (
      <Cadre>
        <h1 className={shared.title}>{titre}</h1>
        <p className={shared.subtitle}>{texte} Pour toute question, contactez votre cabinet.</p>
      </Cadre>
    );
  }

  const { dossier, cabinet } = ouvert;
  // Seuls les éléments demandés sortent d'ici : ni les documents, ni ce qui y a été lu.
  const { evaluation } = evaluer(dossier);
  const suivis = suivreElements(dossier, evaluation);
  const elements = afficherElements(dossier.formality_type, suivis);
  const restants = elements.filter(({ etat, facultatif }) => etat === "attendu" && !facultatif).length;
  const messages = dossier.demandes
    .filter(({ annulee_le, message }) => !annulee_le && message)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));

  return (
    <Cadre>
      <SuiviLecture actif={evaluation.state.code === "lecture_en_cours"} />
      <h1 className={shared.title}>
        {formaliteLabel(dossier.formality_type)}
        {dossier.company_name ? ` · ${dossier.company_name}` : ""}
      </h1>
      <p className={shared.subtitle}>
        Légalgo prépare votre formalité pour {cabinet}.{" "}
        {elements.length === 0
          ? "Nous n'avons rien à vous demander pour l'instant."
          : restants === 0
            ? "Nous avons tout reçu, merci. Nous revenons vers vous si besoin."
            : restants === 1
              ? "Il nous manque 1 élément."
              : `Il nous manque ${restants} éléments.`}
      </p>
      {elements.length > 0 ? (
        <progress
          className={styles.avancement}
          max={elements.length}
          value={elements.length - elements.filter(({ etat }) => etat === "attendu").length}
          aria-label="Éléments déjà reçus"
        />
      ) : null}
      {messages[0] ? <p className={styles.message}>{messages[0].message}</p> : null}
      <FormulaireClient jeton={jeton} elements={elements} />
      <p className={styles.note}>
        Ce lien vous est personnel : ne le transmettez pas. Vos documents ne sont visibles que de votre cabinet et de
        l&apos;équipe Légalgo.
      </p>
    </Cadre>
  );
}
