import type { Alerte } from "@/lib/engine/demandes";

export const MOTS_ALERTE: Record<Alerte["genre"], { titre: (qui: string) => string; texte: string; geste: string | null }> = {
  adresse_refusee: {
    titre: (qui) => `L'adresse e-mail de ${qui} ne fonctionne pas`,
    texte: "L'e-mail a été refusé. Les relances sont arrêtées.",
    geste: null,
  },
  indesirable: {
    titre: (qui) => `${qui} a signalé l'e-mail comme indésirable`,
    texte: "Les relances sont arrêtées. Appelez avant d'écrire de nouveau.",
    geste: null,
  },
  envoi_impossible: {
    titre: (qui) => `L'e-mail pour ${qui} n'est pas parti`,
    texte: "Aucun message n'a été envoyé et aucune relance n'est prévue.",
    geste: "Envoyer maintenant",
  },
  envoi_incertain: {
    titre: (qui) => `On ne sait pas si ${qui} a reçu l'e-mail`,
    texte: "L'envoi a été interrompu. Il n'est pas refait tout seul, pour ne pas écrire deux fois.",
    geste: "Envoyer de nouveau",
  },
  relances_epuisees: {
    titre: (qui) => `${qui} n'a pas répondu à toutes les relances`,
    texte: "Plus rien ne part tout seul. Le mieux est d'appeler.",
    geste: "Renvoyer la demande",
  },
  reponse_email: {
    titre: (qui) => `${qui} a répondu par e-mail`,
    texte: "Les relances sont suspendues. Lisez la réponse, complétez le dossier, puis reprenez-les s'il manque encore quelque chose.",
    geste: null,
  },
  destinataire_absent: {
    titre: (qui) => `Personne à qui écrire chez ${qui}`,
    texte: "Le collaborateur du dossier n'a plus accès. Désignez-en un autre plus bas.",
    geste: null,
  },
  hors_essai: {
    titre: (qui) => `L'e-mail pour ${qui} n'est pas parti`,
    texte: "Le mode essai est actif et cette adresse ne fait pas partie de la liste. Faites-la ajouter par l'administration, ou écrivez vous-même.",
    geste: "Envoyer maintenant",
  },
};
