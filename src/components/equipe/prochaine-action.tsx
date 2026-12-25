import { compterDoutes, suivreElements, type Action } from "@/lib/engine/demandes";
import type { DossierEvalue } from "@/lib/dossiers";
import styles from "./equipe.module.css";

type Consigne = { titre: string; texte: string; lien?: { href: string; label: string } };

const DOCUMENTS = { href: "#documents", label: "Voir les documents" };

function consigne(action: Action, charge: DossierEvalue): Consigne {
  const { dossier, evaluation, suivi } = charge;
  switch (action) {
    case "trancher":
      return {
        titre: "Choisissez la bonne information",
        texte: "Deux informations reçues se contredisent. Corrigez celle qui est fausse, ou confirmez qu'il n'y a pas de problème.",
        lien: { href: "#comparaisons", label: "Voir ce qui se contredit" },
      };
    case "verifier": {
      const { documents } = compterDoutes(dossier, evaluation);
      const comparaison = evaluation.comparaisons.some(({ statut, leve }) => statut === "a_verifier" && !leve);
      const surDocument =
        documents > 0 || evaluation.documents.some(({ ecarte, pieces }) => !ecarte && pieces.some((p) => p.aVerifier.length > 0));
      return {
        titre: "Vérifiez ce que Légalgo n'a pas pu confirmer",
        texte: `${suivi.libelle} avant de continuer. Rien n'est accepté sans votre accord.`,
        lien: comparaison
          ? { href: "#comparaisons", label: "Voir les points" }
          : surDocument
            ? DOCUMENTS
            : { href: "#informations", label: "Voir les réponses" },
      };
    }
    case "demander":
      if (dossier.demandes.length > 0) {
        return {
          titre: suivi.nombre > 1 ? `Il reste ${suivi.nombre} éléments à demander` : "Il reste 1 élément à demander",
          texte: "Soit ce n'est pas encore demandé, soit le document reçu ne convient pas. Relisez, puis validez.",
          lien: { href: "#demande", label: "Voir la demande" },
        };
      }
      return {
        titre: "Relisez et validez la demande",
        texte: "La liste de ce qui manque est prête, déjà répartie entre le client et le cabinet. Rien n'est demandé avant votre validation.",
        lien: { href: "#demande", label: "Voir la demande" },
      };
    case "transmettre":
      return {
        titre: "Donnez son lien au client",
        texte: "Il a des éléments à fournir mais aucun lien valable pour répondre.",
        lien: { href: "#lien-client", label: "Créer le lien" },
      };
    case "decider":
      return {
        titre: "Répondez aux questions sur la situation",
        texte: "Vos réponses disent si d'autres documents sont nécessaires.",
        lien: { href: "#pieces", label: "Voir les questions" },
      };
    case "avancer":
      return {
        titre: suivi.libelle,
        texte: "Tout ce qu'il fallait pour cette étape est là. C'est à l'équipe Légalgo de jouer : ajoutez le document ici quand il est prêt.",
        lien: DOCUMENTS,
      };
    case "attendre_client":
      return {
        titre: "Rien à faire : le client doit répondre",
        texte: "Il répond avec le lien que vous lui avez transmis. Aucun e-mail ne part pour l'instant : relancez-le vous-même si besoin.",
        lien: { href: "#lien-client", label: "Voir son lien" },
      };
    case "attendre_cabinet":
      return {
        titre: "Rien à faire : le cabinet doit répondre",
        texte: "Les questions sont affichées dans son espace, sous «\u00a0À vous\u00a0». Aucun e-mail ne part pour l'instant : prévenez-le si besoin.",
      };
    case "termine":
      return { titre: "Formalité terminée", texte: "Il n'y a plus rien à faire sur ce dossier." };
    case "lire":
    case "a_calculer":
      return { titre: "Lecture des documents en cours", texte: "Quelques secondes. La page se met à jour toute seule." };
  }
}

/** En tête de dossier : la seule chose à faire maintenant, et ce que chacun doit encore fournir. */
export function ProchaineAction({ charge }: { charge: DossierEvalue }) {
  const { titre, texte, lien } = consigne(charge.suivi.action, charge);
  const attendus = suivreElements(charge.dossier, charge.evaluation).filter(({ etat }) => etat === "attendu");
  const compter = (qui: "client" | "cabinet") => {
    const nombre = attendus.filter(({ destinataire }) => destinataire === qui).length;
    return nombre === 0 ? "rien d'attendu" : nombre === 1 ? "1 élément attendu" : `${nombre} éléments attendus`;
  };
  return (
    <section className={styles.maintenant} aria-labelledby="maintenant">
      <p className={styles.surtitre}>À faire maintenant</p>
      <h2 id="maintenant" className={styles.consigne}>
        {titre}
      </h2>
      <p className={styles.texte}>{texte}</p>
      {lien ? (
        <a href={lien.href} className={styles.bouton}>
          {lien.label}
        </a>
      ) : null}
      {charge.dossier.demandes.length > 0 ? (
        <p className={styles.attentes}>
          <span>
            <strong>Client</strong> : {compter("client")}
          </span>
          <span>
            <strong>Cabinet</strong> : {compter("cabinet")}
          </span>
        </p>
      ) : null}
    </section>
  );
}
