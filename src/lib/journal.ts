import type { NomIcone } from "@/components/ui/noms";
import { precisionEvenement } from "@/lib/engine/journal";

/** Colonnes lues par la supervision, et leur mise en forme pour l'affichage. */
export const COLONNES_JOURNAL =
  "id, cabinet_id, dossier_id, category, actor_type, actor_role, event_type, message_human, detail, created_at, dossiers(ref, client_full_name, company_name, formality_type)";

export type DossierCite = { ref: string; client_full_name: string; company_name: string | null; formality_type: string };
export type LigneJournal = {
  id: string;
  cabinet_id: string | null;
  dossier_id: string | null;
  category: "metier" | "systeme";
  actor_type: "utilisateur" | "systeme";
  /** Rôle constaté par la base. Vide avant la phase 3, où seul un cabinet pouvait agir. */
  actor_role: keyof typeof AUTEURS | null;
  event_type: string;
  message_human: string;
  detail: Record<string, unknown> | null;
  created_at: string;
  dossiers: DossierCite | null;
};

export const AUTEURS = {
  cabinet: "Cabinet",
  equipe: "Équipe Légalgo",
  client: "Client",
  administration: "Administration",
  systeme: "Légalgo",
  utilisateur: "Utilisateur",
} as const;

type Mots = { titre: string; icone: NomIcone; pourquoi: string; suite: string };

/** Ce que chaque opération veut dire. Le message exact, lui, reste celui que la base a écrit. */
export const OPERATIONS: Record<string, Mots> = {
  dossier_cree: { titre: "Formalité confiée", icone: "folder-plus", pourquoi: "Un cabinet a confié une formalité à Légalgo.", suite: "Le dossier entre dans la file de l'équipe." },
  contact_client_autorise: { titre: "Contact direct avec le client autorisé", icone: "toggle-right", pourquoi: "Le cabinet décide qui parle à son client.", suite: "Légalgo peut demander directement au client ce qui manque." },
  contact_client_refuse: { titre: "Contact par le cabinet seulement", icone: "buildings", pourquoi: "Le cabinet décide qui parle à son client.", suite: "Les demandes passent par le cabinet. Le lien du client est suspendu." },
  document_depose: { titre: "Document déposé", icone: "file-text", pourquoi: "Un fichier est arrivé dans le dossier.", suite: "Légalgo le lit et le classe." },
  document_type_corrige: { titre: "Type de document choisi", icone: "swap", pourquoi: "Une personne a précisé ce qu'est le document.", suite: "Les contrôles sont refaits avec ce type." },
  document_lu: { titre: "Document lu", icone: "scan", pourquoi: "Chaque document déposé est lu par le moteur local.", suite: "Les informations trouvées sont comparées au reste du dossier." },
  document_lecture_echouee: { titre: "Lecture non aboutie", icone: "file-x", pourquoi: "Le moteur n'a pas pu lire ce fichier.", suite: "Aucune information n'en est tirée." },
  verification_humaine: { titre: "Point tranché", icone: "scales", pourquoi: "Légalgo a posé une question : seule une personne peut y répondre.", suite: "La réponse remplace le doute dans les contrôles." },
  verification_annulee: { titre: "Réponse annulée", icone: "arrow-counter-clockwise", pourquoi: "Une personne est revenue sur sa réponse.", suite: "La question est de nouveau posée." },
  demande_validee: { titre: "Demande validée", icone: "paper-plane-tilt", pourquoi: "Rien n'est demandé sans l'accord d'une personne de l'équipe.", suite: "Les éléments sont attendus du destinataire." },
  demande_annulee: { titre: "Demande annulée", icone: "x-circle", pourquoi: "L'équipe a retiré cette demande.", suite: "Ce qui restait n'est plus attendu." },
  lien_client_cree: { titre: "Lien du client créé", icone: "link-simple", pourquoi: "Le client répond sans compte, avec un lien secret.", suite: "Un seul lien fonctionne à la fois, 30 jours au plus." },
  lien_client_coupe: { titre: "Lien du client coupé", icone: "link-break", pourquoi: "L'équipe a désactivé le lien.", suite: "Le client ne peut plus répondre en ligne jusqu'au prochain lien." },
  lien_client_ouvert: { titre: "Lien ouvert pour la première fois", icone: "eye", pourquoi: "Le client a ouvert sa page.", suite: "Il peut répondre et déposer ses documents." },
  reponses_recues: { titre: "Réponses reçues", icone: "chat-centered-text", pourquoi: "Des informations demandées ont été renseignées.", suite: "Elles sont comparées aux documents du dossier." },
  dossier_affecte: { titre: "Responsable désigné", icone: "user", pourquoi: "Chaque dossier est suivi par une personne de l'équipe.", suite: "Le dossier apparaît dans sa file." },
  interlocuteur_designe: { titre: "Interlocuteur désigné", icone: "handshake", pourquoi: "Chaque cabinet a un contact dans l'équipe.", suite: "Il reçoit les nouveaux dossiers du cabinet." },
  cabinet_cree: { titre: "Cabinet créé", icone: "buildings", pourquoi: "Un cabinet a rejoint Légalgo sur invitation.", suite: "Il peut confier des formalités." },
  equipe_rejointe: { titre: "Membre arrivé dans l'équipe", icone: "users-three", pourquoi: "Son invitation a été acceptée.", suite: "Il peut traiter les dossiers." },
  equipe_acces_retire: { titre: "Accès retiré à un membre", icone: "prohibit", pourquoi: "L'administration compose l'équipe.", suite: "L'accès aux dossiers est fermé aussitôt." },
  equipe_acces_retabli: { titre: "Accès rétabli pour un membre", icone: "user-plus", pourquoi: "L'administration compose l'équipe.", suite: "L'accès aux dossiers est rouvert aussitôt." },
  invitation_creee: { titre: "Invitation créée", icone: "envelope-simple", pourquoi: "Aucun compte ne s'ouvre sans invitation.", suite: "Le lien sert une fois, dans les 14 jours." },
  invitation_revoquee: { titre: "Invitation annulée", icone: "prohibit", pourquoi: "L'invitation n'avait plus lieu d'être.", suite: "Son lien ne fonctionne plus." },
  client_cree: { titre: "Fiche client créée", icone: "user-plus", pourquoi: "Le cabinet tient son répertoire.", suite: "La fiche peut recevoir des formalités." },
  client_modifie: { titre: "Fiche client modifiée", icone: "pencil-simple", pourquoi: "Le cabinet a corrigé ou complété une fiche.", suite: "Les dossiers déjà ouverts ne changent pas." },
  clients_reunis: { titre: "Deux fiches client réunies", icone: "users", pourquoi: "Le cabinet a confirmé qu'il s'agissait du même client.", suite: "Formalités et notes sont sur la fiche gardée." },
  societe_creee: { titre: "Fiche société créée", icone: "buildings", pourquoi: "Le cabinet tient son répertoire.", suite: "La fiche peut recevoir des formalités." },
  societe_modifiee: { titre: "Fiche société modifiée", icone: "pencil-simple", pourquoi: "Le cabinet a corrigé ou complété une fiche.", suite: "Les dossiers déjà ouverts ne changent pas." },
  societes_reunies: { titre: "Deux fiches société réunies", icone: "buildings", pourquoi: "Le cabinet a confirmé qu'il s'agissait de la même société.", suite: "Formalités et notes sont sur la fiche gardée." },
  fiche_supprimee: { titre: "Fiche supprimée", icone: "trash", pourquoi: "Le cabinet a retiré une fiche sans formalité.", suite: "Seule cette trace demeure." },
  dossier_supprime: { titre: "Dossier supprimé", icone: "trash", pourquoi: "Le dossier a été retiré.", suite: "Seule cette trace demeure." },
};

const AUTRE: Mots = { titre: "Événement", icone: "info", pourquoi: "Opération enregistrée par la base.", suite: "Aucune suite particulière." };

export type Evenement = LigneJournal & Mots & { auteur: string; /** De quoi il s'agit, quand la base n'a retenu qu'un code. */ precision: string | null };

export function lireEvenement(ligne: LigneJournal): Evenement {
  return {
    ...ligne,
    ...(OPERATIONS[ligne.event_type] ?? AUTRE),
    auteur: AUTEURS[ligne.actor_role ?? (ligne.actor_type === "systeme" ? "systeme" : "cabinet")],
    precision: precisionEvenement(ligne, ligne.dossiers?.formality_type ?? null),
  };
}
