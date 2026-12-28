import type { DocumentAffiche, InfoAffichee, OptionType, QuestionAffichee } from "@/components/equipe/verification";
import type { DossierCharge, DossierEvalue } from "@/lib/dossiers";
import { lectureIncertaine, type Analyse } from "@/lib/engine/analyse";
import { demandeDuDocument } from "@/lib/engine/demandes";
import { CIBLE_HORS_SUJET, cibleChamp, type DocumentEvalue } from "@/lib/engine/evaluation";
import { champDefinition, PIECE_CODES, pieceDefinition } from "@/lib/engine/pieces";
import { nomDossier } from "@/lib/adresses";
import { iaActive } from "@/lib/ia";
import { cleQuestion, motsDuChamp, type Question } from "@/lib/points";

/** Ce que le moteur dit d'un document, réduit à ce que l'écran de vérification montre. */

const sansPoint = (texte: string) => texte.replace(/\.$/, "");

export function presenterQuestion(document: DocumentEvalue, question: Question): QuestionAffichee {
  const cle = cleQuestion(question);
  const base = { cle, valeur: null, note: null, page: 1, repere: null };
  switch (question.genre) {
    case "type_inconnu":
      return {
        ...base,
        genre: "type_inconnu",
        titre: "Quel est ce document ?",
        note:
          document.lecture === "echouee"
            ? `Légalgo n'a pas pu le lire. ${document.erreur ?? "Fichier illisible."} Regardez-le, puis dites ce que c'est.`
            : document.lecture === "a_lire"
              ? "Il n'a pas encore été lu."
              : "Légalgo ne l'a pas reconnu. Rien n'est supposé à votre place.",
      };
    case "type_contredit": {
      const reconnu = pieceDefinition(question.reconnu).label;
      return {
        ...base,
        genre: "type_contredit",
        titre: "Quel est ce document ?",
        note: `L'équipe a choisi « ${document.pieces[0]?.label ?? "un autre type"} », mais Légalgo y lit « ${reconnu} ».`,
        reconnu,
      };
    }
    case "type_probable": {
      const piece = document.pieces.find((p) => p.cle === question.piece)!;
      return {
        ...base,
        genre: "type_probable",
        titre: "Est-ce le bon type ?",
        valeur: piece.label,
        note: question.controle.explication,
        page: piece.lue?.pages[0] ?? 1,
        cible: question.controle.cible,
        empreinte: question.controle.empreinte,
        bon: "Oui, c'est ça",
      };
    }
    case "signature": {
      const piece = document.pieces.find((p) => p.cle === question.piece);
      return {
        ...base,
        genre: "signature",
        titre: "Ce document est-il signé ?",
        note: "Une signature à la main ne peut pas être reconnue automatiquement.",
        page: piece?.lue?.pages[1] ?? 1,
        cible: question.controle.cible,
      };
    }
    case "ecart":
      return {
        ...base,
        genre: "ecart",
        titre: "Ce document convient-il ?",
        note: `${sansPoint(question.controle.explication)}.`,
        cible: question.controle.cible,
        empreinte: question.controle.empreinte,
      };
    case "autre":
      return {
        ...base,
        genre: "autre",
        titre: question.controle.titre,
        note: `${sansPoint(question.controle.explication)}.`,
        cible: question.controle.cible,
        empreinte: question.controle.empreinte,
        bon: "J'ai vérifié, c'est bon",
      };
    case "valeur":
    case "absente": {
      const { champ, piece } = question;
      const mots = motsDuChamp(champ);
      const lu = champ.lu;
      const absente = question.genre === "absente";
      return {
        ...base,
        genre: question.genre,
        titre: absente ? `${champ.label} : que lit-on ?` : mots.question,
        valeur: champ.valeur,
        note: absente
          ? "Légalgo ne l'a pas trouvé dans le document."
          : `${champ.label}, page ${lu?.page ?? 1}. ${lu && lu.autres.length > 0 ? `Lu aussi : ${lu.autres.join(", ")}.` : "Lecture peu sûre."}`,
        page: lu?.page ?? 1,
        repere: lu?.valeur ?? null,
        cible: cibleChamp(piece, champ.cle),
        champ: champ.label,
        bon: mots.bon,
        corriger: mots.corriger,
        date: champDefinition(champ.cle).type === "date",
      };
    }
  }
}

const METHODE = { texte_natif: "lue dans le texte du fichier", ocr: "lue sur l'image", ia: "lue par une IA extérieure" } as const;

function presenterLecture({ origine, source }: Analyse): string {
  const pages = source.pages.length > 1 ? `${source.pages.length} pages` : "1 page";
  const avertissements = source.avertissements.length > 0 ? ` ${source.avertissements.join(" ")}` : "";
  return `${pages}. ${origine === "ia" ? "Lu par une IA extérieure, à la demande d'une personne." : "Lu sur notre serveur, rien n'a été envoyé à une IA."}${avertissements}`;
}

function libelleRelecture(document: DocumentEvalue): string | null {
  if (!document.relancable) return null;
  return document.lecture === "a_lire" ? "Lire ce document" : "Relancer la lecture";
}

export function presenterDocument({ dossier }: DossierEvalue, document: DocumentEvalue): DocumentAffiche {
  return {
    id: document.id,
    nom: document.nom,
    titre: document.pieces.map(({ label }) => label).join(", ") || document.nom,
    societe: nomDossier(dossier),
    url: `/fichiers/${document.id}`,
    demande: demandeDuDocument(dossier, document.id)?.libelle ?? null,
    etat: document.erreur,
    enCours: document.lecture === "en_cours",
    jamaisLu: document.jamaisLu && !document.ecarte,
    ecarte: document.ecarte,
    horsSujet: CIBLE_HORS_SUJET,
    type: document.pieces.length === 1 ? document.pieces[0]!.type : null,
    corrige: document.corrige,
    relire: libelleRelecture(document),
    iaPossible: !document.ecarte && iaActive() && document.analyse !== null && lectureIncertaine(document.analyse),
    lecture: document.analyse ? presenterLecture(document.analyse) : null,
    infos: document.ecarte
      ? []
      : document.pieces.flatMap((piece) =>
          piece.champs.map(
            ({ cle, label, valeur, lu, corrige, doute }): InfoAffichee => ({
              cible: cibleChamp(piece.cle, cle),
              label: document.pieces.length > 1 ? `${piece.label} : ${label.toLowerCase()}` : label,
              valeur,
              lue: lu?.valeur ?? null,
              corrige,
              doute: doute !== null,
              origine: lu
                ? `Page ${lu.page}, ${METHODE[lu.methode]}${lu.confiance === null ? "" : ` à ${lu.confiance} %`}. « ${lu.extrait} »${lu.certifiee ? " Confirmée par la bande de lecture optique." : ""}`
                : corrige
                  ? "Écrite par l'équipe."
                  : "Légalgo ne l'a pas trouvée.",
              page: lu?.page ?? 1,
              repere: lu?.valeur ?? null,
            })
          )
        ),
    controles: document.ecarte
      ? []
      : document.pieces.flatMap(({ controles }) =>
          controles
            .filter(({ statut, leve }) => statut === "conforme" || leve)
            .map(({ cible, titre, explication, leve, ouiNon }) => ({ cible, titre, explication, leve, ouiNon }))
        ),
  };
}

export function choixDeType(dossier: DossierCharge, documentId: string): { attendus: OptionType[]; autres: OptionType[] } {
  const attendus = demandeDuDocument(dossier, documentId)?.accepte ?? [];
  const options = (codes: readonly (typeof PIECE_CODES)[number][]) => codes.map((code) => ({ code, label: pieceDefinition(code).label }));
  return { attendus: options(attendus), autres: options(PIECE_CODES.filter((code) => !attendus.includes(code))) };
}
