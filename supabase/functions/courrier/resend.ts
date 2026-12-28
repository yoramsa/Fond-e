import type { Evenement, Issue, Prestataire } from "./prestataire.ts";
import { recent } from "./signature.ts";

const OFFICIELLE = "https://api.resend.com";
/** Resend reconnaît un envoi déjà fait pendant 24 heures. Une heure de marge. */
const MEMOIRE_MINUTES = 23 * 60;

const texteDe = (valeur: unknown) => (typeof valeur === "string" ? valeur : "");
/** Un nom entre guillemets : la virgule de « Légalgo, pour le compte de… » sépare sinon deux expéditeurs. */
const expediteur = ({ nom, adresse }: { nom: string; adresse: string }) => `"${nom.replace(/["\\<>]/g, "")}" <${adresse}>`;

/** Seul le code est lu. Le message de Resend peut contenir une adresse : il ne sort jamais d'ici. */
async function comprendre(reponse: Response): Promise<Issue> {
  const { status } = reponse;
  const corps = (await reponse.json().catch(() => null)) as { id?: string; name?: string; message?: string } | null;
  if (reponse.ok) return { issue: "acceptee", reference: corps?.id ?? null };
  // Même clé déjà utilisée ou en cours : l'e-mail est peut-être parti. Jamais une nouvelle clé.
  if (status === 409) return { issue: "inconnue" };
  if (status === 429) {
    const epuise = ["daily_quota_exceeded", "monthly_quota_exceeded"].includes(corps?.name ?? "");
    return { issue: "reportee", motif: epuise ? "quota_epuise" : "trop_d_envois" };
  }
  if (status === 401 || status === 403) return { issue: "reportee", motif: "acces_refuse" };
  if (status >= 400 && status < 500) {
    return { issue: "refusee", motif: /[`'"]to[`'"]/.test(texteDe(corps?.message)) ? "adresse_invalide" : "refus_prestataire" };
  }
  // Une panne de leur côté ne dit pas si le message est parti. Le même identifiant permet de réessayer sans doublon.
  return { issue: "inconnue" };
}

const enOctets = (base64: string) => Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));

/** Signature des appels de Resend (norme Standard Webhooks) : identifiant, heure et corps exact. */
async function authentique(secret: string, entetes: Headers, corps: string): Promise<string | null> {
  const id = entetes.get("svix-id");
  const heure = entetes.get("svix-timestamp");
  if (!id || !recent(heure)) return null;
  const cle = await crypto.subtle.importKey("raw", enOctets(secret.replace(/^whsec_/, "")), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  const signe = new TextEncoder().encode(`${id}.${heure}.${corps}`);
  // Plusieurs signatures pendant un changement de secret : une seule suffit.
  for (const signature of (entetes.get("svix-signature") ?? "").split(" ").slice(0, 10)) {
    const [version, valeur] = signature.split(",");
    if (version !== "v1" || !valeur) continue;
    const recue = await Promise.resolve(valeur).then(enOctets).catch(() => null);
    if (recue && (await crypto.subtle.verify("HMAC", cle, recue, signe))) return id;
  }
  return null;
}

type Recu = {
  type?: string;
  created_at?: string;
  data?: { email_id?: string; tags?: Record<string, string>; bounce?: { type?: string } };
};

function traduire({ type, data }: Recu): Pick<Evenement, "type" | "motif"> | null {
  switch (type) {
    case "email.sent":
      return { type: "acceptee", motif: null };
    case "email.delivered":
      return { type: "remise", motif: null };
    case "email.delivery_delayed":
      return { type: "retardee", motif: null };
    case "email.bounced":
      // Boîte pleine ou serveur absent : l'adresse n'est pas en cause.
      return { type: "refusee", motif: data?.bounce?.type === "Permanent" ? "adresse_refusee" : "boite_indisponible" };
    case "email.suppressed":
      return { type: "refusee", motif: "adresse_refusee" };
    case "email.failed":
      return { type: "refusee", motif: "refus_prestataire" };
    case "email.complained":
      return { type: "plainte", motif: null };
    default:
      return null;
  }
}

/** `adresse` : celle de Resend, ou une machine locale pour les essais. Aucune autre. */
export function resend({ cle, secretEvenements, adresse = OFFICIELLE }: { cle: string; secretEvenements: string; adresse?: string }): Prestataire {
  if (adresse !== OFFICIELLE && !["127.0.0.1", "localhost"].includes(new URL(adresse).hostname)) throw new Error("Adresse de Resend inattendue.");
  return {
    nom: "resend",
    memoireMinutes: MEMOIRE_MINUTES,
    async envoyer(courriel, signal) {
      const reponse = await fetch(`${adresse}/emails`, {
        method: "POST",
        headers: { Authorization: `Bearer ${cle}`, "Content-Type": "application/json", "User-Agent": "legalgo/1.0", "Idempotency-Key": courriel.id },
        body: JSON.stringify({
          from: expediteur(courriel.expediteur),
          to: [courriel.destinataire],
          subject: courriel.sujet,
          text: courriel.texte,
          html: courriel.html,
          ...(courriel.repondreA && { reply_to: courriel.repondreA }),
          // Rendue dans chaque événement : c'est elle qui relie la réponse de Resend à notre envoi.
          tags: [{ name: "communication", value: courriel.id }],
        }),
        redirect: "error",
        signal,
      }).catch(() => null);
      return reponse ? comprendre(reponse) : { issue: "inconnue" };
    },
    async lireEvenements(entetes, corps) {
      const evenement_id = await authentique(secretEvenements, entetes, corps);
      if (!evenement_id) return null;
      const recu = JSON.parse(corps) as Recu;
      const traduit = traduire(recu);
      const communication_id = recu.data?.tags?.communication ?? null;
      // Un webhook reçoit les événements de tout le compte : ceux d'un autre projet sont ignorés, sans être lus ni notés.
      if (!traduit || !communication_id) return [];
      return [{ evenement_id, communication_id, reference: recu.data?.email_id ?? null, ...traduit, survenu_le: recu.created_at ?? new Date().toISOString() }];
    },
  };
}
