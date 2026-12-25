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
  equipe: { nom: string } | null;
  admin: boolean;
};

export const identifier = cache(async (): Promise<Personne | null> => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const [membre, equipe, admin] = await Promise.all([
    supabase.from("cabinet_members").select("cabinet_id").eq("user_id", user.id).maybeSingle(),
    supabase.from("equipe_legalgo").select("nom").eq("user_id", user.id).eq("actif", true).maybeSingle(),
    supabase.from("platform_admins").select("user_id").eq("user_id", user.id).maybeSingle(),
  ]);
  const error = membre.error ?? equipe.error ?? admin.error;
  if (error) throw new Error(`Lecture des droits impossible : ${error.message}`);
  return {
    supabase,
    user,
    cabinetId: membre.data?.cabinet_id ?? null,
    equipe: equipe.data,
    admin: admin.data !== null,
  };
});

/*
 * Chaque page et chaque action revérifie les droits ici, sans se fier au seul proxy :
 * une action serveur est joignable directement. La base les vérifie encore ensuite.
 * « / » renvoie chacun vers son espace.
 */
async function exiger(): Promise<Personne> {
  return (await identifier()) ?? redirect("/connexion");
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
