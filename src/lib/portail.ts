import "server-only";
import type { DossierCharge } from "@/lib/dossiers";
import { estAcces, jetonDe } from "@/lib/acces-portail";
import { signerOrdre } from "@/lib/ordre";
import { clientAnonyme } from "@/lib/supabase/anonyme";

/**
 * Opérations du client, reconnu par son seul lien. `acces` : le nom public de ce lien ; le secret est dans son cookie. La base vérifie à chaque fois la signature
 * de ce serveur, la validité du lien et l'autorisation du cabinet.
 */
type PortailOuvert = {
  etat: "ouvert";
  cabinet: string;
  dossier: DossierCharge;
};
export type Portail = PortailOuvert | { etat: "introuvable" | "expire" | "suspendu" | "perdu" };

type Operation = Extract<Parameters<typeof signerOrdre>[0], `portail_${string}`>;

export async function portail<T>(
  operation: Operation,
  acces: string,
  contenu: Record<string, unknown> = {}
): Promise<{ data: T; error: null } | { data: null; error: { message: string } }> {
  const jeton = await jetonDe(acces);
  if (!jeton) return { data: null, error: { message: "Lien invalide." } };
  const { data, error } = await clientAnonyme().rpc(operation, signerOrdre(operation, null, { ...contenu, jeton }));
  return error ? { data: null, error } : { data: data as T, error: null };
}

export async function ouvrirPortail(acces: string): Promise<Portail> {
  if (!estAcces(acces)) return { etat: "introuvable" };
  if (!(await jetonDe(acces))) return { etat: "perdu" };
  const { data, error } = await portail<Portail>("portail_ouvrir", acces);
  if (error) throw new Error(`Ouverture du portail impossible : ${error.message}`);
  return data;
}
