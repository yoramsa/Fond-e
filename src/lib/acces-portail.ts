import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";

/**
 * Le secret du lien n'est jamais dans une adresse demandée au serveur : ni journal, ni historique, ni capture
 * d'écran ne le gardent. Il voyage après le « # », que le navigateur garde pour lui, puis dans un cookie
 * illisible par la page. L'adresse visible ne porte que `acces`, dont on ne peut pas remonter au secret.
 */
const JETON = /^[0-9a-f]{64}$/;
const ACCES = /^[0-9a-f]{16}$/;
const TRENTE_JOURS = 30 * 86_400;

export const accesDuLien = (jeton: string): string | null =>
  JETON.test(jeton) ? createHash("sha256").update(`acces:${jeton}`).digest("hex").slice(0, 16) : null;

const nom = (acces: string) => `portail_${acces}`;

const REGLES = { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: TRENTE_JOURS } as const;

/** Un cookie par lien : deux dossiers ouverts côte à côte ne se mélangent jamais. */
export const biscuit = (acces: string, jeton: string) => [nom(acces), jeton, REGLES] as const;

export const estAcces = (texte: string) => ACCES.test(texte);

export async function jetonDe(acces: string): Promise<string | null> {
  if (!estAcces(acces)) return null;
  const jeton = (await cookies()).get(nom(acces))?.value ?? "";
  return accesDuLien(jeton) === acces ? jeton : null;
}

/** Ce navigateur, pour ce lien : un second secret, tiré au premier code demandé. Le lien transféré ne l'emporte pas. */
const nomAppareil = (acces: string) => `appareil_${acces}`;

export async function appareilDe(acces: string): Promise<string | null> {
  const appareil = (await cookies()).get(nomAppareil(acces))?.value ?? "";
  return JETON.test(appareil) ? appareil : null;
}

export async function marquerAppareil(acces: string): Promise<void> {
  if (await appareilDe(acces)) return;
  (await cookies()).set(nomAppareil(acces), randomBytes(32).toString("hex"), REGLES);
}
