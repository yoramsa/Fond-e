import { ACCORD_A_OBTENIR, PARUTION_ATTENDUE, SIGNATURE_ATTENDUE, type Action } from "@/lib/engine/parcours";
import { demandeDuGreffe } from "@/lib/engine/depot";
import { etatEnvoi } from "@/lib/engine/statuts/envois";
import type { Route } from "next";
import type { NomIcone } from "@/components/ui/noms";
import { FICHES } from "@/lib/fiches-documents";
import { adresseDossier } from "@/lib/adresses";
import type { DossierEvalue } from "@/lib/dossiers";
import { MOTS_ALERTE } from "@/components/courrier/mots";
import { alertesOuvertes, compterDoutes, lienActif, suivreElements, type ElementSuivi } from "@/lib/engine/demandes";
import { cibleChamp, type ComparaisonEvaluee, type ControleEvalue, type DocumentEvalue, type PieceEvaluee } from "@/lib/engine/evaluation";
import { NE_SAIT_PAS } from "@/lib/engine/informations";
import { estActe } from "@/lib/engine/statuts/actes";
import { validationStatuts } from "@/lib/engine/statuts/preparer";
import { RECONNUES_A_LA_MAIN, champDefinition, type PieceCode } from "@/lib/engine/pieces";
import { formatDate, formatDateTime, pluriel } from "@/lib/format";

/**
 * Mise en mots de ce que le moteur a établi : une question par point, et l'endroit où y répondre.
 * Aucune décision ici : priorités, statuts et comptes viennent tous du moteur.
 */

/** Type lu par Légalgo, seulement s'il contredit celui choisi par une personne. */
function typeContredit({ corrige, reconnus, pieces }: DocumentEvalue): PieceCode | null {
  if (!corrige || pieces.some(({ type }) => RECONNUES_A_LA_MAIN.has(type)) || pieces.some(({ type }) => reconnus.includes(type))) return null;
  return reconnus[0] ?? null;
}

type Champ = PieceEvaluee["champs"][number];
export type Question =
  | { genre: "type_inconnu" }
  | { genre: "type_contredit"; reconnu: PieceCode }
  | { genre: "type_probable" | "ecart" | "autre" | "signature"; piece: string; controle: ControleEvalue }
  | { genre: "valeur" | "absente"; piece: string; champ: Champ };

/** Ce qu'une personne doit dire d'un document, une question à la fois. */
export function questionsDuDocument(document: DocumentEvalue): Question[] {
  if (document.ecarte || document.lecture === "en_cours") return [];
  if (document.pieces.length === 0) return [{ genre: "type_inconnu" }];
  // Tant que le type est douteux, les autres questions n'ont pas de sens.
  const reconnu = typeContredit(document);
  if (reconnu) return [{ genre: "type_contredit", reconnu }];
  return document.pieces.flatMap((piece) =>
    piece.controles
      .filter(({ statut, leve }) => statut !== "conforme" && !leve)
      .flatMap((controle): Question[] => {
        const base = { piece: piece.cle, controle };
        if (controle.statut === "ecart") return [{ genre: "ecart", ...base }];
        const champs = (genre: "valeur" | "absente", garder: (champ: Champ) => boolean): Question[] =>
          piece.champs.filter(garder).map((champ) => ({ genre, piece: piece.cle, champ }));
        switch (controle.regle.id) {
          case "CTL-TYPE":
            return [{ genre: "type_probable", ...base }];
          case "CTL-SIGNATURE":
            return [{ genre: "signature", ...base }];
          case "CTL-VALEURS":
            return champs("valeur", ({ doute }) => doute !== null);
          case "CTL-COMPLETUDE":
            return champs("absente", ({ valeur, indispensable }) => valeur === null && indispensable);
          default:
            return [{ genre: "autre", ...base }];
        }
      })
  );
}

const PAR_TYPE: Record<string, { une: string; question: string; bon: string; corriger: string; icone: NomIcone }> = {
  date: { une: "une date", question: "Cette date est-elle bien lue ?", bon: "Oui, elle est exacte", corriger: "Corriger la date", icone: "calendar-blank" },
  montant: { une: "un montant", question: "Ce montant est-il bien lu ?", bon: "Oui, il est exact", corriger: "Corriger le montant", icone: "receipt" },
  nom: { une: "un nom", question: "Ce nom est-il bien lu ?", bon: "Oui, il est exact", corriger: "Corriger le nom", icone: "user" },
  adresse: { une: "une adresse", question: "Cette adresse est-elle bien lue ?", bon: "Oui, elle est exacte", corriger: "Corriger l'adresse", icone: "house-simple" },
};
const AUTRE_TYPE = {
  une: "une information", question: "Cette information est-elle bien lue ?", bon: "Oui, elle est exacte", corriger: "Corriger", icone: "eye",
} as const;
export const motsDuChamp = (champ: Champ) => PAR_TYPE[champDefinition(champ.cle).type] ?? AUTRE_TYPE;

type Mots = { action: string; constat: string; question: string; bouton: string; garder: string; reposer: string };
const COMPARAISONS: Record<string, Partial<Mots>> = {
  "CMP-SIEGE": {
    action: "Choisir la bonne adresse du siège", constat: "Deux adresses se contredisent", question: "Quelle est l'adresse du siège ?",
    bouton: "Comparer les adresses", garder: "Garder cette adresse", reposer: "Quelle est l'adresse exacte du siège de la société ?",
  },
  "CMP-DENOMINATION": {
    action: "Choisir le bon nom de la société", constat: "Deux noms de société se contredisent", question: "Quel est le nom de la société ?",
    bouton: "Comparer les noms", garder: "Garder ce nom", reposer: "Quel est le nom exact de la société ?",
  },
  "CMP-CAPITAL": {
    action: "Choisir le bon capital", constat: "Deux montants de capital se contredisent", question: "Quel est le capital de la société ?",
    bouton: "Comparer les montants", garder: "Garder ce montant", reposer: "Quel est le montant exact du capital ?",
  },
  "CMP-VERSEMENT-PREVU": {
    action: "Corriger la somme à verser", constat: "La somme à verser ne va pas avec le capital", question: "Quel montant faut-il corriger ?",
    bouton: "Comparer les montants", reposer: "Quel est le montant du capital, et quelle somme versez-vous à la création ?",
  },
  "CMP-ACTIONS": {
    action: "Choisir le bon nombre d'actions", constat: "Deux nombres d'actions se contredisent", question: "Combien y a-t-il d'actions ?",
    garder: "Garder ce nombre", reposer: "Combien d'actions la société aura-t-elle ?",
  },
  "CMP-PRESIDENT": { action: "Vérifier qui est le président", constat: "Deux noms de président se contredisent", question: "Quel est le bon nom du président ?", bouton: "Comparer les noms", garder: "Garder ce nom" },
  "CMP-ASSOCIE": { action: "Vérifier qui est l'associé", constat: "Deux noms d'associé se contredisent", question: "Quel est le bon nom de l'associé ?", bouton: "Comparer les noms", garder: "Garder ce nom" },
  "CMP-CLIENT": { action: "Vérifier le nom du client", constat: "Le nom du client diffère", question: "Est-ce la même personne ?", bouton: "Comparer les noms" },
  "CMP-NAISSANCE": { action: "Vérifier la date de naissance", constat: "Deux dates de naissance se contredisent", question: "Quelle est la bonne date de naissance ?", bouton: "Comparer les dates", garder: "Garder cette date" },
  "CMP-VERSEMENT": { question: "Quelle est la somme versée ?", bouton: "Comparer les montants", garder: "Garder ce montant" },
  "CMP-TITULAIRE": { action: "Vérifier le nom sur le justificatif", constat: "Le justificatif est au nom de quelqu'un d'autre", question: "Ce justificatif convient-il ?", bouton: "Comparer les noms" },
};

export function motsDeComparaison({ regle, titre }: ComparaisonEvaluee): Mots {
  return {
    action: `Vérifier : ${titre.toLowerCase()}`,
    constat: "Deux informations ne concordent pas",
    question: `${titre} : que faut-il retenir ?`,
    bouton: "Comparer",
    garder: "Garder cette valeur",
    reposer: "",
    ...COMPARAISONS[regle.id],
  };
}

export type Point = {
  cle: string;
  href: Route;
  icone: NomIcone;
  /** Ce qu'il faut faire : « Choisir la bonne adresse du siège ». */
  action: string;
  /** Ce qui se passe, en titre. */
  constat: string;
  raison: string;
  bouton: string;
  valeurs: { origine: string; valeur: string }[];
  documentId: string | null;
};

const comparaisonsOuvertes = ({ evaluation }: DossierEvalue) =>
  evaluation.comparaisons.filter(({ statut, leve }) => statut !== "conforme" && !leve);

/** Repère stable d'une question, pour l'adresse de la page et l'enchaînement des points. */
export const cleQuestion = (question: Question): string =>
  "champ" in question ? cibleChamp(question.piece, question.champ.cle) : "controle" in question ? question.controle.cible : "type";

function pointDocument(charge: DossierEvalue, document: DocumentEvalue, question: Question): Point {
  const nom = document.pieces[0]?.label ?? document.nom;
  const cle = cleQuestion(question);
  const point = (icone: NomIcone, action: string, constat: string, raison: string): Point => ({
    cle: `${document.id}|${cle}`,
    href: adresseDossier(charge.dossier.id, `/documents/${document.id}?${new URLSearchParams({ q: cle })}`),
    icone, action, constat, raison,
    bouton: "Ouvrir le document",
    valeurs: [],
    documentId: document.id,
  });
  switch (question.genre) {
    case "type_inconnu":
      return document.lecture === "echouee"
        ? point("file-x", "Regarder un fichier illisible", "Un fichier n'a pas pu être lu", document.erreur ?? "Lecture impossible")
        : point("question", "Dire quel est ce document", "Un document n'est pas reconnu", document.nom);
    case "valeur": {
      const mots = motsDuChamp(question.champ);
      return point(mots.icone, `Confirmer ${mots.une}`, `Confirmez ${mots.une}`, `${nom} : lecture peu sûre`);
    }
    case "absente":
      return point("pencil-simple", "Compléter une information", "Une information manque", `${nom} : ${question.champ.label.toLowerCase()} non trouvé`);
    case "signature":
      return point("pen-nib", "Dire si un document est signé", "Ce document est-il signé ?", nom);
    case "type_probable":
    case "type_contredit":
      return point("files", "Confirmer le type d'un document", "Confirmez le type d'un document", document.nom);
    case "ecart":
    case "autre":
      return point("warning-circle", `Vérifier : ${question.controle.titre.toLowerCase()}`, question.controle.titre, question.controle.explication);
  }
}

/** Tout ce que l'équipe doit trancher dans un dossier, dans l'ordre où le faire. */
export function pointsDuDossier(charge: DossierEvalue): Point[] {
  const { dossier, evaluation } = charge;
  const doutes = compterDoutes(dossier, evaluation);
  return [
    ...comparaisonsOuvertes(charge).map((comparaison): Point => {
      const mots = motsDeComparaison(comparaison);
      const contradiction = comparaison.statut === "ecart";
      return {
        cle: comparaison.cible,
        href: adresseDossier(dossier.id, `/comparaison?${new URLSearchParams({ cible: comparaison.cible })}`),
        icone: contradiction ? "git-diff" : "scales",
        action: mots.action,
        constat: mots.constat,
        raison: contradiction ? "Deux informations différentes, le dossier est arrêté" : comparaison.explication,
        bouton: mots.bouton,
        valeurs: comparaison.elements.map(({ origine, valeur }) => ({ origine, valeur })),
        documentId: comparaison.elements.find(({ documentId }) => documentId)?.documentId ?? null,
      };
    }),
    ...doutes.fichiers.flatMap((id) => {
      const document = evaluation.documents.find((d) => d.id === id);
      return document ? questionsDuDocument(document).map((question) => pointDocument(charge, document, question)) : [];
    }),
    ...(doutes.reponses > 0
      ? [
          {
            cle: "reponses",
            href: adresseDossier(dossier.id, "/informations"),
            icone: "chat-centered-text",
            action: doutes.reponses > 1 ? `Lire ${doutes.reponses} réponses` : "Lire une réponse",
            constat: doutes.reponses > 1 ? `${doutes.reponses} réponses à lire` : "Une réponse à lire",
            raison: dossier.informations.some(({ valeur }) => valeur === NE_SAIT_PAS) ? "La personne ne savait pas" : "Réponse à votre question",
            bouton: "Voir les réponses",
            valeurs: [],
            documentId: null,
          } satisfies Point,
        ]
      : []),
  ];
}

export type Pas = Omit<Point, "href" | "bouton"> & { bloque: boolean; lien: { href: Route; label: string } | null; texte: string };

/** Dossiers arrêtés tant que l'équipe n'a rien fait : une demande du greffe, une contradiction, ou un client sans lien valable. */
export const BLOQUANTES: readonly Action[] = ["regulariser", "trancher", "transmettre", "joindre"];

/** Ce que Légalgo fera seul. `null` : aucune relance automatique en cours pour cette personne. */
function relanceAuto({ relances }: DossierEvalue["dossier"], chez: "client" | "cabinet"): string | null {
  const siennes = (relances ?? []).filter(({ destinataire, etat }) => destinataire === chez && ["attente", "active", "pause"].includes(etat));
  if (siennes.length === 0) return null;
  const prochaine = siennes.flatMap(({ prochaine_le }) => prochaine_le ?? []).sort()[0];
  if (prochaine) return `Rien à faire pour vous. Prochaine relance automatique le ${formatDate(prochaine)}.`;
  return siennes.every(({ etat }) => etat === "pause") ? "Les relances automatiques sont en pause." : "Rien à faire pour vous. Les relances partent toutes seules.";
}

/** La seule chose à faire maintenant, d'après l'action calculée par le moteur. */
export function prochainPas(charge: DossierEvalue): Pas {
  const { dossier, evaluation, suivi } = charge;
  const vers = (suite: string) => adresseDossier(dossier.id, suite);
  const pas = (icone: NomIcone, action: string, raison: string, texte: string, lien: Pas["lien"], plus: Pick<Partial<Pas>, "constat"> = {}): Pas => ({
    cle: suivi.action, icone, action, constat: action, raison, texte, lien, valeurs: [], documentId: null, ...plus,
    bloque: BLOQUANTES.includes(suivi.action),
  });
  switch (suivi.action) {
    case "trancher":
    case "verifier": {
      const points = pointsDuDossier(charge);
      const premier =
        suivi.action === "trancher"
          ? points.find(({ cle }) => evaluation.comparaisons.some((c) => c.cible === cle && c.statut === "ecart"))
          : points[0];
      if (!premier) return pas("eye", suivi.libelle, "", "Rien n'est accepté sans votre accord.", { href: vers("/documents"), label: "Voir les documents" });
      const { href, bouton, ...reste } = premier;
      const autres = points.length - 1;
      return {
        ...reste,
        bloque: BLOQUANTES.includes(suivi.action),
        texte: `${suivi.action === "trancher" ? "Dites laquelle est juste." : premier.raison.endsWith(".") ? premier.raison : `${premier.raison}.`}${
          autres > 0 ? ` Il restera ensuite ${pluriel(autres, "point à régler", "points à régler")}.` : ""
        }`,
        lien: { href, label: bouton },
      };
    }
    case "demander": {
      const n = suivi.nombre;
      const suite = dossier.demandes.length > 0;
      return pas(
        "paper-plane-tilt",
        `Valider une demande de ${pluriel(n, "élément", "éléments")}`,
        "Prête, il manque votre accord",
        suite
          ? "Ce n'est pas encore demandé, ou le document reçu ne convient pas. Relisez, puis validez."
          : "Tout ce qui manque est réuni en une seule fois. Rien ne part sans votre accord.",
        { href: vers("/demande"), label: "Relire la demande" },
        { constat: suite ? pluriel(n, "élément reste à demander", "éléments restent à demander") : "La demande est prête, relisez-la" }
      );
    }
    case "joindre": {
      const { genre, destinataire } = alertesOuvertes(dossier)[0]!;
      const { titre, texte } = MOTS_ALERTE[genre];
      const qui = destinataire === "client" ? dossier.client_full_name : (dossier.cabinet?.name ?? "le cabinet");
      return pas(genre === "reponse_email" ? "envelope-simple" : "warning-circle", titre(qui), "À reprendre en main", texte, { href: vers("/demandes"), label: "Régler" });
    }
    case "transmettre": {
      const expire = dossier.liens_client.length > 0 && !lienActif(dossier);
      return pas(
        expire ? "link-break" : "link-simple",
        expire ? "Redonner un lien au client" : "Donner son lien au client",
        expire ? "Bloqué : son lien ne fonctionne plus" : "Il ne peut pas encore répondre",
        "Il a des éléments à fournir, mais aucun lien valable pour répondre.",
        { href: vers("/demandes"), label: "Créer le lien" }
      );
    }
    case "decider": {
      const question = evaluation.attentes.find(({ statut, ouverte }) => statut === "a_determiner" && ouverte)?.question;
      return pas(
        "question",
        "Répondre à une question",
        question ?? "Le moteur ne tranche pas seul",
        "Votre réponse dit si un autre document est nécessaire.",
        { href: vers("/informations#pieces"), label: "Répondre" },
        { constat: question ?? "Une question à trancher" }
      );
    }
    case "avancer": {
      const autre = () => {
        const attendue = evaluation.attentes.find(({ label }) => suivi.libelle.endsWith(` : ${label.toLowerCase()}`));
        const fiche = attendue && FICHES[attendue.code];
        // Préparé puis déposé sans signature : il ne reste qu'à déposer la version signée.
        const aPreparer = attendue && estActe(attendue.code) && attendue.statut !== "a_signer";
        return pas(
          "pen-nib",
          suivi.libelle,
          fiche?.raison ?? "Tout ce qu'il fallait est là",
          fiche?.texte ?? "Ajoutez le document au dossier quand il est prêt.",
          { href: vers(attendue ? `/deposer/${attendue.code}` : "/documents"), label: aPreparer ? "Préparer le document" : "Déposer le document" }
        );
      };
      const validation = validationStatuts(dossier.informations);
      const aComparer = evaluation.attentes.find((attente) => attente.aComparer);
      if (suivi.libelle === ACCORD_A_OBTENIR) {
        const quiValide = validation?.par === "client" ? "Le client" : "Le cabinet";
        if (validation?.remarque) {
          return pas(
            "chat-centered-text",
            "Corriger les statuts",
            `${quiValide} les a relus`,
            `Correction demandée : « ${validation.remarque.length > 160 ? `${validation.remarque.slice(0, 160)}…` : validation.remarque} »`,
            { href: vers("/statuts"), label: "Voir les statuts" },
            { constat: `${quiValide} demande une correction des statuts` }
          );
        }
        return validation
          ? pas("pen-nib", "Refaire valider les statuts", "Le texte a changé depuis l'accord", "L'accord portait sur un autre texte. Relisez les statuts, puis demandez un nouvel accord.", { href: vers("/statuts"), label: "Voir les statuts" })
          : pas("chat-centered-text", "Faire valider les statuts", "Il faut l'accord du cabinet ou du client", "Demandez au cabinet, ou au client s'il est joignable, de relire le projet. Rien ne part à la signature sans cet accord.", {
              href: vers("/statuts"),
              label: "Demander l'accord",
            });
      }
      if (aComparer?.aComparer) {
        return pas("scales", "Comparer les statuts signés", "Avant de les utiliser", "Vérifiez que le fichier signé est bien le texte accepté, mot pour mot, avec sa date et sa signature.", {
          href: vers("/statuts"),
          label: "Comparer",
        });
      }
      // La première étape est finie et aucun projet n'est là : c'est à Légalgo de le rédiger.
      if (evaluation.attentes.some(({ code, statut }) => code === "projet_statuts" && statut === "a_venir")) {
        return pas(
          "pen-nib",
          "Préparer le projet de statuts",
          "Tout ce qu'il fallait est là",
          "Légalgo le rédige avec les informations du dossier. Le client et le cabinet n'ont rien à faire. Vous le relisez avant de l'ajouter.",
          { href: vers("/statuts"), label: "Préparer les statuts" },
          { constat: "Le projet de statuts est à préparer" }
        );
      }
      const aRenvoyer = suivi.libelle.startsWith("À renvoyer") && evaluation.attentes.find(({ code }) => etatEnvoi(code, dossier, evaluation) === "a_renvoyer");
      if (aRenvoyer) {
        return pas("pen-nib", suivi.libelle, "Le texte a changé depuis l'envoi", "Annulez l'envoi en cours, puis envoyez le nouveau texte.", {
          href: vers(aRenvoyer.code === "statuts_signes" ? "/statuts" : `/actes/${aRenvoyer.code}`),
          label: "Voir le document",
        });
      }
      if (suivi.libelle.endsWith(" : statuts datés et signés")) {
        return pas("pen-nib", suivi.libelle, "Le texte est accepté", "Téléchargez la version à signer, envoyez-la chez le prestataire de signature, puis notez l'envoi.", {
          href: vers("/statuts"),
          label: "Faire signer les statuts",
        });
      }
      return autre();
    }
    case "attendre_client":
      if (suivi.libelle === SIGNATURE_ATTENDUE) {
        const premier = evaluation.attentes.find(({ code }) => etatEnvoi(code, dossier, evaluation) === "envoyee");
        return pas("hourglass", suivi.nombre > 1 ? `Attendre ${suivi.nombre} documents signés` : "Attendre la signature", suivi.libelle, "Quand un document est signé, déposez le fichier dans le dossier. Légalgo ne reçoit rien tout seul.", {
          href: vers(premier && premier.code !== "statuts_signes" ? `/actes/${premier.code}` : "/statuts"),
          label: "Suivre la signature",
        });
      }
      return pas("hourglass", "Le client doit répondre", suivi.libelle, relanceAuto(dossier, "client") ?? "Rien à faire pour vous. Aucun e-mail ne part d'ici : relancez-le vous-même si besoin.", {
        href: vers("/demandes"),
        label: relanceAuto(dossier, "client") ? "Voir la demande" : "Relancer le client",
      });
    case "attendre_cabinet":
      return pas("hourglass", "Le cabinet doit répondre", suivi.libelle, relanceAuto(dossier, "cabinet") ?? "Rien à faire pour vous. Les questions sont dans son espace. Aucun e-mail ne part d'ici.", {
        href: vers("/demandes"),
        label: "Voir la demande",
      });
    case "attendre_organisme":
      return suivi.libelle === PARUTION_ATTENDUE
        ? pas("hourglass", "Attendre la parution de l'annonce", suivi.libelle, "Le journal remet une attestation. Déposez-la dans le dossier dès que vous l'avez.", { href: vers("/actes/annonce_legale"), label: "Suivre l'annonce" })
        : pas("hourglass", "Attendre la décision du greffe", suivi.libelle, "Regardez le Guichet unique chaque jour : Légalgo n'y est pas relié. Notez ici la décision, ou la correction demandée.", { href: vers("/depot"), label: "Suivre le dépôt" });
    case "regulariser": {
      const { objectif_le } = demandeDuGreffe(dossier)!;
      const autres = pointsDuDossier(charge).length;
      const depasse = Date.parse(objectif_le) < Date.now();
      return pas(
        "warning-circle",
        "Répondre au greffe",
        depasse ? "Le délai de 48 heures est dépassé" : `À faire avant le ${formatDateTime(objectif_le)}`,
        `${depasse ? `Il fallait répondre avant le ${formatDateTime(objectif_le)}.` : `Objectif : répondre avant le ${formatDateTime(objectif_le)}.`}${autres > 0 ? ` ${pluriel(autres, "point est aussi à régler", "points sont aussi à régler")} dans les documents.` : ""}`,
        { href: vers("/depot"), label: "Voir la demande" },
        { constat: "Le greffe demande une correction" }
      );
    }
    case "deposer": {
      const rejete = dossier.depots?.some(({ etat }) => etat === "rejete");
      return pas(
        "bank",
        rejete ? "Déposer de nouveau à l'INPI" : "Déposer la formalité à l'INPI",
        rejete ? "Le greffe a rejeté le premier dépôt" : "Toutes les pièces sont réunies",
        "Déposez vous-même sur le Guichet unique : Légalgo n'y est pas relié. Notez ensuite la référence et ajoutez la preuve du dépôt.",
        { href: vers("/depot"), label: "Préparer le dépôt" }
      );
    }
    case "cloturer":
      return pas("seal-check", "Remettre le dossier au cabinet", "Tout est réuni", "Vérifiez les documents ci-dessous, puis remettez-les. Le cabinet les trouve dans son espace, et le dossier est clos.", null);
    case "termine":
      return pas("seal-check", "La formalité est terminée", "", "Les documents sont remis au cabinet et le dossier est clos. La facturation se fait hors de Légalgo.", null);
    case "lire":
    case "a_calculer":
      return pas("waveform", "Légalgo lit les documents", "Quelques secondes", "La page se met à jour toute seule.", null);
  }
}

/** Ce que Légalgo a réellement fait, compté dans les faits enregistrés. */
export function travailFait({ evaluation }: DossierEvalue): { nombre: number; texte: string; suite: "/documents" }[] {
  const lus = evaluation.documents.filter(({ lecture, pieces, ecarte }) => lecture === "lue" && pieces.length > 0 && !ecarte);
  const pieces = lus.flatMap((document) => document.pieces);
  const trouvees = pieces.flatMap(({ champs }) => champs).filter(({ lu }) => lu).length;
  const reussis = [...pieces.flatMap(({ controles }) => controles), ...evaluation.comparaisons].filter(({ statut }) => statut === "conforme").length;
  return [
    { nombre: lus.length, texte: pluriel(lus.length, "document lu et classé", "documents lus et classés"), suite: "/documents" as const },
    { nombre: trouvees, texte: pluriel(trouvees, "information retrouvée", "informations retrouvées"), suite: "/documents" as const },
    { nombre: reussis, texte: pluriel(reussis, "contrôle réussi", "contrôles réussis"), suite: "/documents" as const },
  ].filter(({ nombre }) => nombre > 0);
}

export function attendus({ dossier, evaluation }: DossierEvalue): { client: number; cabinet: number } {
  const elements = suivreElements(dossier, evaluation).filter(({ etat }) => etat === "attendu");
  const client = elements.filter(({ destinataire }) => destinataire === "client").length;
  return { client, cabinet: elements.length - client };
}

const JOUR = 86_400_000;
export type Attente = {
  relancer: boolean;
  /** Où en est la personne. */
  texte: string;
  /** Ce qu'elle doit encore, compté. */
  manque: string;
  /** Quand il ne manque qu'une chose. */
  element: ElementSuivi | null;
};

/** Où en est la personne attendue, et s'il est temps de la relancer. Tout vient des dates enregistrées. */
export function attente(charge: DossierEvalue, chez: "client" | "cabinet", depuis: string, now = new Date()): Attente {
  const demandes = suivreElements(charge.dossier, charge.evaluation).filter(({ destinataire }) => destinataire === chez);
  const manquants = demandes.filter(({ etat }) => etat === "attendu");
  const reste = {
    manque: `${pluriel(manquants.length, "élément", "éléments")}${manquants.length < demandes.length ? ` sur ${demandes.length}` : ""}`,
    element: manquants.length === 1 ? manquants[0]! : null,
  };
  const auto = relanceAuto(charge.dossier, chez);
  if (auto) return { relancer: false, texte: auto.replace("Rien à faire pour vous. ", "").replace(/\.$/, ""), ...reste };
  const age = Math.floor((now.getTime() - Date.parse(depuis)) / JOUR);
  const lien = chez === "client" ? lienActif(charge.dossier) : null;
  if (lien) {
    const jours = Math.ceil((Date.parse(lien.expire_le) - now.getTime()) / JOUR);
    if (jours <= 5) return { relancer: true, texte: jours <= 1 ? "Le lien expire aujourd'hui" : `Le lien expire dans ${jours} jours`, ...reste };
    if (!lien.premier_acces) {
      const jamais = (now.getTime() - Date.parse(lien.created_at)) / JOUR >= 3;
      return { relancer: jamais, texte: jamais ? "Lien jamais ouvert" : "Lien pas encore ouvert", ...reste };
    }
  }
  if (age >= 5) return { relancer: true, texte: "Aucune réponse", ...reste };
  if (manquants.length < demandes.length) return { relancer: false, texte: "A commencé à répondre", ...reste };
  return { relancer: false, texte: lien?.premier_acces ? "Lien ouvert" : `Demandé ${age < 1 ? "il y a peu" : "ces jours-ci"}`, ...reste };
}
