// Fonction Supabase « courrier » : envoie ce que la base a préparé et reçoit les événements du prestataire.
// COURRIER_PRESTATAIRE choisit entre simulation et envoi réel : sans ce réglage, elle ne démarre pas.
import { resend } from "./resend.ts";
import { simulateur } from "./simulateur.ts";
import { traiter, type Reglages } from "./traitement.ts";

declare const Deno: { env: { get(nom: string): string | undefined }; serve(repondre: (demande: Request) => Promise<Response>): void };
declare const EdgeRuntime: { waitUntil(travail: Promise<unknown>): void };

const lire = (nom: string) => {
  const valeur = Deno.env.get(nom);
  if (!valeur) throw new Error(`Réglage manquant : ${nom}`);
  return valeur;
};

/** Aucun choix par défaut : simuler ou envoyer pour de vrai doit être écrit. */
function choisir() {
  const nom = lire("COURRIER_PRESTATAIRE");
  if (nom === "resend") return resend({ cle: lire("RESEND_LEGALGO"), secretEvenements: lire("COURRIER_SECRET_EVENEMENTS") });
  if (nom === "simulateur") return simulateur(lire("COURRIER_SIMULATEUR"), lire("COURRIER_SECRET_EVENEMENTS"));
  throw new Error("Prestataire inconnu.");
}

/** « tous » ouvre l'envoi à de vrais clients. Tout le reste est une liste d'adresses. */
function autorisees() {
  const texte = lire("COURRIER_DESTINATAIRES").trim();
  return texte === "tous" ? null : texte.toLowerCase().split(/[\s,;]+/).filter(Boolean);
}

const reglages: Reglages = {
  base: lire("SUPABASE_URL"),
  clePublique: lire("SUPABASE_ANON_KEY"),
  // Donnée par Supabase à ses fonctions. Elle ne sert qu'à obtenir un lien de mot de passe.
  cleService: lire("SUPABASE_SERVICE_ROLE_KEY"),
  secret: lire("COURRIER_SECRET"),
  site: lire("COURRIER_SITE"),
  adresseExpediteur: lire("COURRIER_EXPEDITEUR"),
  repondreA: Deno.env.get("COURRIER_REPONSES") ?? null,
  prestataire: choisir(),
  autorisees: autorisees(),
};

Deno.serve((demande) => traiter(demande, reglages, (travail) => EdgeRuntime.waitUntil(travail)));
