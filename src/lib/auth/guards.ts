import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

/**
 * Qui est connecté, et à quel titre. Les trois rôles sont indépendants :
 * cabinet (confie), équipe (traite), administration technique (supervise).
 */
export type Personne = {
  supabase: SupabaseClient;
  user: User;
  cabinetId: string | null;
  /** Son cabinet, son propre nom, et la personne de l'équipe qui le suit. */
  cabinet: { nom: string; moi: string | null; contact: string | null; responsable: boolean } | null;
  equipe: { nom: string } | null;
  admin: boolean;
};

type Appartenance = { cabinet_id: string; nom: string | null; role: "admin" | "agent"; cabinet: { name: string; contact: { nom: string } | null } | null };

/** Second code exigé de l'équipe et de l'administration, selon la base : sans objet, à installer, à saisir, ou donné. */
export type SecondFacteur = "non" | "installer" | "saisir" | "fait";

/**
 * L'identité est lue dans le jeton, sur place, pour demander tout le reste en une seule attente. Le service
 * d'identité confirme en même temps que la session n'a pas été fermée : sans son accord, rien de ce qui a été lu ne sert.
 */
const lire = cache(async (): Promise<{ personne: Personne; facteur: SecondFacteur } | null> => {
  const supabase = await createClient();
  const { data: jeton } = await supabase.auth.getClaims();
  const id = jeton?.claims.sub;
  if (!id) return null;

  const [session, membre, equipe, admin, facteur] = await Promise.all([
    supabase.auth.getUser(),
    supabase
      .from("cabinet_members")
      .select("cabinet_id, nom, role, cabinet:cabinets(name, contact:equipe_legalgo!cabinets_interlocuteur_fkey(nom))")
      .eq("user_id", id)
      .eq("actif", true)
      .maybeSingle<Appartenance>(),
    supabase.from("equipe_legalgo").select("nom").eq("user_id", id).eq("actif", true).maybeSingle(),
    supabase.from("platform_admins").select("user_id").eq("user_id", id).maybeSingle(),
    supabase.rpc("second_facteur_requis").returns<SecondFacteur>(),
  ]);
  const user = session.data.user;
  if (user?.id !== id) return null;
  const error = membre.error ?? equipe.error ?? admin.error ?? facteur.error;
  if (error) throw new Error(`Lecture des droits impossible : ${error.message}`);
  const cabinet = membre.data?.cabinet;
  const personne = {
    supabase,
    user,
    cabinetId: membre.data?.cabinet_id ?? null,
    cabinet: cabinet ? { nom: cabinet.name, moi: membre.data?.nom ?? null, contact: cabinet.contact?.nom ?? null, responsable: membre.data?.role === "admin" } : null,
    equipe: equipe.data,
    admin: admin.data !== null,
  };
  return { personne, facteur: facteur.data as SecondFacteur };
});

/** `null` : personne n'est connecté. */
export const secondFacteur = async (): Promise<SecondFacteur | null> => (await lire())?.facteur ?? null;

/** La personne connectée, seulement si elle a donné tout ce que son compte exige. */
export async function identifier(): Promise<Personne | null> {
  const lu = await lire();
  return lu && (lu.facteur === "non" || lu.facteur === "fait") ? lu.personne : null;
}

/** Comme `identifier`, mais mène à la saisie du second code s'il manque. */
export async function identifierOuVerifier(): Promise<Personne | null> {
  const personne = await identifier();
  if (!personne && (await lire())) redirect("/verification");
  return personne;
}

/**
 * Vérifie les droits et lit en même temps ce que la page va montrer. La base ne rend que ce que la personne
 * peut voir ; si ses droits manquent, la lecture est jetée et c'est leur refus qui compte.
 */
export async function avec<Droits, Lecture>(droits: Promise<Droits>, lecture: Promise<Lecture>): Promise<[Droits, Lecture]> {
  const [personne, lu] = await Promise.allSettled([droits, lecture]);
  if (personne.status === "rejected") throw personne.reason;
  if (lu.status === "rejected") throw lu.reason;
  return [personne.value, lu.value];
}

/*
 * Chaque page et chaque action revérifie les droits ici, sans se fier au seul proxy :
 * une action serveur est joignable directement. La base les vérifie encore ensuite.
 * « / » renvoie chacun vers son espace.
 */
async function exiger(): Promise<Personne> {
  return (await identifierOuVerifier()) ?? redirect("/connexion");
}

export type CabinetContext = Personne & { cabinetId: string };
export async function requireCabinetMember(): Promise<CabinetContext> {
  const personne = await exiger();
  if (!personne.cabinetId) redirect("/");
  return { ...personne, cabinetId: personne.cabinetId };
}

export type EquipeContext = Personne & { equipe: { nom: string } };
export async function requireEquipe(): Promise<EquipeContext> {
  const personne = await exiger();
  if (!personne.equipe) redirect("/");
  return { ...personne, equipe: personne.equipe };
}

export async function requirePlatformAdmin(): Promise<Personne> {
  const personne = await exiger();
  if (!personne.admin) redirect("/");
  return personne;
}

/** Personne qui intervient sur les dossiers : équipe ou cabinet, jamais l'administration technique. */
export function intervenant(personne: Personne | null): personne is Personne {
  return personne !== null && (personne.equipe !== null || personne.cabinetId !== null);
}

export async function requireIntervenant(): Promise<Personne> {
  const personne = await exiger();
  if (!intervenant(personne)) redirect("/");
  return personne;
}

/** Limite une lecture au cabinet de la personne ; `undefined` pour l'équipe, qui les voit tous. */
export const portee = ({ equipe, cabinetId }: Personne): string | undefined => (equipe ? undefined : (cabinetId ?? undefined));
