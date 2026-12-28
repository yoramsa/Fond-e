import type { Evenement, Issue, Prestataire } from "./prestataire.ts";
import { recent, verifier } from "./signature.ts";

/**
 * Faux prestataire, sur cette machine seulement : il range les messages au lieu de les envoyer.
 * Il refuse toute adresse extérieure, pour qu'aucun essai ne puisse sortir d'ici.
 */
export function simulateur(adresse: string, secret: string): Prestataire {
  const { hostname } = new URL(adresse);
  if (!["127.0.0.1", "localhost", "host.docker.internal"].includes(hostname)) throw new Error("Le simulateur ne fonctionne qu'en local.");
  return {
    nom: "simulateur",
    memoireMinutes: 30,
    async envoyer(courriel, signal): Promise<Issue> {
      const reponse = await fetch(`${adresse}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": courriel.id },
        body: JSON.stringify(courriel),
        signal,
      }).catch(() => null);
      if (!reponse) return { issue: "inconnue" };
      if (reponse.ok) {
        const lue = (await reponse.json().catch(() => null)) as { reference?: string } | null;
        return { issue: "acceptee", reference: lue?.reference ?? null };
      }
      if (reponse.status === 400) return { issue: "refusee", motif: "adresse_invalide" };
      if (reponse.status === 429) return { issue: "reportee", motif: "trop_d_envois" };
      // Une panne de leur côté ne dit pas si le message est déjà parti.
      return reponse.status === 503 ? { issue: "reportee", motif: "prestataire_indisponible" } : { issue: "inconnue" };
    },
    async lireEvenements(entetes, corps) {
      const heure = entetes.get("x-simulateur-heure");
      if (!recent(heure) || !(await verifier(secret, `${heure}.${corps}`, entetes.get("x-simulateur-signature")))) return null;
      return JSON.parse(corps) as Evenement[];
    },
  };
}
