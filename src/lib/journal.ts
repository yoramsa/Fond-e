import type { NomIcone } from "@/components/ui/noms";
import { precisionEvenement } from "@/lib/engine/journal";

/** Colonnes lues par la supervision, et leur mise en forme pour l'affichage. */
export const COLONNES_JOURNAL =
  "id, cabinet_id, dossier_id, category, actor_type, actor_role, event_type, message_human, detail, created_at";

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
  code_client_accepte: { titre: "Client confirmé par un code", icone: "seal-check", pourquoi: "Un code envoyé à son adresse e-mail a été saisi.", suite: "Ce navigateur est reconnu tant que le lien vaut." },
  code_client_bloque: { titre: "Codes faux sur le lien du client", icone: "warning-circle", pourquoi: "Cinq codes faux de suite ont été saisis.", suite: "Ce code ne fonctionne plus. En cas de doute, créez un nouveau lien." },
  reponses_recues: { titre: "Réponses reçues", icone: "chat-centered-text", pourquoi: "Des informations demandées ont été renseignées.", suite: "Elles sont comparées aux documents du dossier." },
  dossier_affecte: { titre: "Responsable désigné", icone: "user", pourquoi: "Chaque dossier est suivi par une personne de l'équipe.", suite: "Le dossier apparaît dans sa file." },
  interlocuteur_designe: { titre: "Interlocuteur désigné", icone: "handshake", pourquoi: "Chaque cabinet a un contact dans l'équipe.", suite: "Il reçoit les nouveaux dossiers du cabinet." },
  cabinet_cree: { titre: "Cabinet créé", icone: "buildings", pourquoi: "Un cabinet a rejoint Légalgo sur invitation.", suite: "Il peut confier des formalités." },
  equipe_rejointe: { titre: "Membre arrivé dans l'équipe", icone: "users-three", pourquoi: "Son invitation a été acceptée.", suite: "Il peut traiter les dossiers." },
  equipe_acces_retire: { titre: "Accès retiré à un membre", icone: "prohibit", pourquoi: "L'administration compose l'équipe.", suite: "L'accès aux dossiers est fermé aussitôt." },
  second_facteur_retire: { titre: "Téléphone retiré d'un compte", icone: "lock-simple", pourquoi: "Téléphone perdu ou changé.", suite: "Ses sessions sont fermées. La personne en installe un autre à sa prochaine connexion." },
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
  courriel_envoye: { titre: "E-mail envoyé", icone: "envelope-simple", pourquoi: "Une demande a été validée par l'équipe.", suite: "Les délais de relance partent de cet envoi." },
  relance_envoyee: { titre: "Relance envoyée", icone: "envelope-simple", pourquoi: "Des éléments manquaient encore à l'échéance.", suite: "La suivante attend le prochain délai." },
  courriel_remis: { titre: "E-mail remis", icone: "check-circle", pourquoi: "Le serveur du destinataire l'a accepté.", suite: "Cela ne dit pas qu'il a été lu." },
  courriel_echec: { titre: "E-mail non remis", icone: "warning-circle", pourquoi: "L'adresse ou le message a été refusé.", suite: "Les relances s'arrêtent et l'équipe est prévenue." },
  courriel_incertain: { titre: "Envoi interrompu", icone: "warning-circle", pourquoi: "Le prestataire n'a pas répondu à temps.", suite: "Il n'est pas refait seul : une personne décide." },
  annonce_fin_envoye: { titre: "E-mail de fin envoyé au cabinet", icone: "envelope-simple", pourquoi: "L'équipe a clos le dossier.", suite: "Le cabinet télécharge ses documents dans son espace." },
  annonce_fin_remis: { titre: "E-mail de fin remis au cabinet", icone: "check-circle", pourquoi: "Le serveur du cabinet l'a accepté.", suite: "Cela ne dit pas qu'il a été lu." },
  annonce_fin_echec: { titre: "E-mail de fin non remis", icone: "warning-circle", pourquoi: "L'adresse ou le message a été refusé.", suite: "Le message reste à copier dans le dossier." },
  annonce_fin_incertain: { titre: "E-mail de fin interrompu", icone: "warning-circle", pourquoi: "Le prestataire n'a pas répondu à temps.", suite: "Il n'est pas refait seul : une personne décide." },
  relances_pause: { titre: "Relances en pause", icone: "clock", pourquoi: "L'équipe a suspendu les relances.", suite: "Rien ne part avant la reprise." },
  relances_reprises: { titre: "Relances reprises", icone: "clock-counter-clockwise", pourquoi: "L'équipe a levé la pause.", suite: "Une seule relance part, au prochain créneau ouvré." },
  relances_reglees: { titre: "Délais de relance changés", icone: "gear-six", pourquoi: "L'équipe règle le rythme des relances.", suite: "Les relances en cours suivent les nouveaux délais." },
  essai_regle: { titre: "Adresses d'essai changées", icone: "gear-six", pourquoi: "L'administration choisit qui peut recevoir un e-mail pendant les essais.", suite: "Seules les adresses de la liste recevront un e-mail." },
  reponse_email_notee: { titre: "Réponse par e-mail signalée", icone: "chat-centered-text", pourquoi: "Une personne de l'équipe a lu une réponse reçue par e-mail.", suite: "Les relances sont suspendues." },
  adresse_client_corrigee: { titre: "Adresse du client corrigée", icone: "pencil-simple", pourquoi: "L'ancienne adresse n'était pas la bonne.", suite: "L'ancien lien est coupé, un nouveau part à la bonne adresse." },
  collaborateur_designe: { titre: "Destinataire du cabinet changé", icone: "user", pourquoi: "Une autre personne du cabinet suit la formalité.", suite: "Les prochains messages lui sont adressés." },
  courrier_actif: { titre: "E-mails automatiques en service", icone: "toggle-right", pourquoi: "Une personne autorisée les a mis en service ou repris.", suite: "Les demandes validées partent par e-mail." },
  courrier_suspendu: { titre: "E-mails automatiques suspendus", icone: "prohibit", pourquoi: "L'interrupteur général a été utilisé.", suite: "Rien ne part avant la reprise." },
  courrier_manuel: { titre: "Retour aux messages manuels", icone: "copy", pourquoi: "L'administration a arrêté les e-mails automatiques.", suite: "L'équipe copie ses messages elle-même." },
  dossier_supprime: { titre: "Dossier supprimé", icone: "trash", pourquoi: "Le dossier a été retiré.", suite: "Seule cette trace demeure." },
};

const AUTRE: Mots = { titre: "Événement", icone: "info", pourquoi: "Opération enregistrée par la base.", suite: "Aucune suite particulière." };

export type Evenement = LigneJournal & Mots & { dossiers: DossierCite | null; auteur: string; /** De quoi il s'agit, quand la base n'a retenu qu'un code. */ precision: string | null };

export function lireEvenement(ligne: LigneJournal, dossiers: DossierCite | null): Evenement {
  return {
    ...ligne,
    ...(OPERATIONS[ligne.event_type] ?? AUTRE),
    auteur: AUTEURS[ligne.actor_role ?? (ligne.actor_type === "systeme" ? "systeme" : "cabinet")],
    dossiers,
    precision: precisionEvenement(ligne, dossiers?.formality_type ?? null),
  };
}
