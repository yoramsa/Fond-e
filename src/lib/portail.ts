import "server-only";
import type { DossierCharge } from "@/lib/dossiers";
import { signerOrdre } from "@/lib/ordre";
import { clientAnonyme } from "@/lib/supabase/anonyme";

/**
 * Opérations du client, reconnu par son seul lien. La base vérifie à chaque fois la signature
 * de ce serveur, la validité du lien et l'autorisation du cabinet.
 */
type PortailOuvert = {
  etat: "ouvert";
  cabinet: string;
  dossier: DossierCharge;
};
export type Portail = PortailOuvert | { etat: "introuvable" | "expire" | "suspendu" };

const JETON = /^[0-9a-f]{64}$/;

type Operation = Extract<Parameters<typeof signerOrdre>[0], `portail_${string}`>;

export async function portail<T>(
  operation: Operation,
  jeton: string,
  contenu: Record<string, unknown> = {}
): Promise<{ data: T; error: null } | { data: null; error: { message: string } }> {
  if (!JETON.test(jeton)) return { data: null, error: { message: "Lien invalide." } };
  const { data, error } = await clientAnonyme().rpc(operation, signerOrdre(operation, null, { ...contenu, jeton }));
  return error ? { data: null, error } : { data: data as T, error: null };
}

export async function ouvrirPortail(jeton: string): Promise<Portail> {
  if (!JETON.test(jeton)) return { etat: "introuvable" };
  const { data, error } = await portail<Portail>("portail_ouvrir", jeton);
  if (error) throw new Error(`Ouverture du portail impossible : ${error.message}`);
  return data;
}
