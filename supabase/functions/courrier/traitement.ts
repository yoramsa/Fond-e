import { composer, composerCode, type Envoi, type EnvoiCode } from "./message.ts";
import type { Issue, Prestataire } from "./prestataire.ts";
import { recent, signer, verifier } from "./signature.ts";

export type Reglages = {
  base: string;
  clePublique: string;
  /** Clé propre à cette fonction : elle n'ouvre ni le portail, ni les lectures, ni les données. */
  secret: string;
  site: string;
  adresseExpediteur: string;
  repondreA: string | null;
  prestataire: Prestataire;
  /** Second verrou, indépendant de la base : seules ces adresses. `null` : toutes, réglage explicite du lancement. */
  autorisees: readonly string[] | null;
};

const DUREE_MAX_MS = 90_000;
const DELAI_ENVOI_MS = 15_000;
const CORPS_MAX = 512_000;

async function appeler<T>(reglages: Reglages, operation: string, contenu: Record<string, unknown>): Promise<T> {
  const p_ordre = JSON.stringify({ ...contenu, operation, emis_le: Math.floor(Date.now() / 1000) });
  const reponse = await fetch(`${reglages.base}/rest/v1/rpc/${operation}`, {
    method: "POST",
    headers: { apikey: reglages.clePublique, "Content-Type": "application/json" },
    body: JSON.stringify({ p_ordre, p_signature: await signer(reglages.secret, p_ordre) }),
    signal: AbortSignal.timeout(DELAI_ENVOI_MS),
  });
  // Ni l'ordre ni la réponse dans l'erreur : ils contiennent une adresse et un lien.
  if (!reponse.ok) throw new Error(`${operation} : réponse ${reponse.status}`);
  return (await reponse.json()) as T;
}

type Compose = { sujet: string; texte: string; html: string; expediteur: string };

async function remettre({ prestataire, autorisees, adresseExpediteur, repondreA }: Reglages, id: string, adresse: string, { expediteur, ...message }: Compose): Promise<Issue> {
  if (autorisees !== null && !autorisees.includes(adresse.toLowerCase())) return { issue: "refusee", motif: "hors_essai" };
  return prestataire
    .envoyer({ id, destinataire: adresse, expediteur: { nom: expediteur, adresse: adresseExpediteur }, repondreA, ...message }, AbortSignal.timeout(DELAI_ENVOI_MS))
    .catch(() => ({ issue: "inconnue" as const }));
}

/**
 * Un e-mail à la fois, du choix à la conclusion : une interruption n'en laisse jamais plus d'un en suspens,
 * et la base sait lequel. Un code passe avant le reste : quelqu'un l'attend devant sa page.
 */
export async function envoyerTout(reglages: Reglages): Promise<number> {
  const { prestataire } = reglages;
  const debut = Date.now();
  let nombre = 0;
  while (Date.now() - debut < DUREE_MAX_MS) {
    const code = await appeler<EnvoiCode | null>(reglages, "courrier_prendre_code", {});
    if (code) {
      await appeler(reglages, "courrier_conclure_code", { id: code.id, ...(await remettre(reglages, code.id, code.adresse, composerCode(code))) });
      nombre += 1;
      continue;
    }
    const envoi = await appeler<Envoi | null>(reglages, "courrier_prendre", {
      prestataire: prestataire.nom,
      memoire_minutes: prestataire.memoireMinutes,
    });
    if (!envoi) break;
    await appeler(reglages, "courrier_conclure", { id: envoi.id, essai: envoi.essai, ...(await remettre(reglages, envoi.id, envoi.adresse, composer(envoi, reglages.site))) });
    nombre += 1;
  }
  return nombre;
}

/** `enArriereplan` : garde la fonction en vie après la réponse. */
export async function traiter(demande: Request, reglages: Reglages, enArriereplan: (travail: Promise<unknown>) => void): Promise<Response> {
  const chemin = new URL(demande.url).pathname;
  if (demande.method !== "POST") return new Response(null, { status: 405 });

  if (chemin.endsWith("/envoyer")) {
    const heure = demande.headers.get("x-legalgo-heure");
    if (!recent(heure) || !(await verifier(reglages.secret, `reveil:${heure}`, demande.headers.get("x-legalgo-signature")))) {
      return new Response(null, { status: 401 });
    }
    enArriereplan(envoyerTout(reglages).catch((erreur: Error) => console.error("[courrier]", erreur.message)));
    return new Response(null, { status: 202 });
  }

  if (chemin.endsWith(`/evenements/${reglages.prestataire.nom}`)) {
    const corps = await demande.text();
    if (corps.length > CORPS_MAX) return new Response(null, { status: 413 });
    const evenements = await reglages.prestataire.lireEvenements(demande.headers, corps).catch(() => null);
    if (!evenements) return new Response(null, { status: 401 });
    try {
      for (const evenement of evenements) await appeler(reglages, "courrier_evenement", { ...evenement, prestataire: reglages.prestataire.nom });
    } catch (erreur) {
      // Le prestataire le renverra : un événement déjà noté ne compte pas deux fois.
      console.error("[courrier]", (erreur as Error).message);
      return new Response(null, { status: 503 });
    }
    return new Response(null, { status: 204 });
  }
  return new Response(null, { status: 404 });
}
