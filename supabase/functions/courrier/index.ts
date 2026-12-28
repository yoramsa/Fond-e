// Fonction Supabase « courrier » : envoie ce que la base a préparé et reçoit les événements du prestataire.
// Non déployée. Aucun prestataire réel n'est relié : sans simulateur, elle ne démarre pas.
import { simulateur } from "./simulateur.ts";
import { traiter, type Reglages } from "./traitement.ts";

declare const Deno: { env: { get(nom: string): string | undefined }; serve(repondre: (demande: Request) => Promise<Response>): void };
declare const EdgeRuntime: { waitUntil(travail: Promise<unknown>): void };

const lire = (nom: string) => {
  const valeur = Deno.env.get(nom);
  if (!valeur) throw new Error(`Réglage manquant : ${nom}`);
  return valeur;
};

const reglages: Reglages = {
  base: lire("SUPABASE_URL"),
  clePublique: lire("SUPABASE_ANON_KEY"),
  secret: lire("COURRIER_SECRET"),
  site: lire("COURRIER_SITE"),
  adresseExpediteur: lire("COURRIER_EXPEDITEUR"),
  repondreA: Deno.env.get("COURRIER_REPONSES") ?? null,
  prestataire: simulateur(lire("COURRIER_SIMULATEUR"), lire("COURRIER_SECRET_EVENEMENTS")),
};

Deno.serve((demande) => traiter(demande, reglages, (travail) => EdgeRuntime.waitUntil(travail)));
