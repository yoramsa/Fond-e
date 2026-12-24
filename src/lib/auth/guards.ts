import "server-only";
import { redirect } from "next/navigation";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

export type CabinetContext = {
  supabase: SupabaseClient;
  user: User;
  cabinetId: string;
};

/**
 * Revérifie l'authentification ET l'appartenance à un cabinet côté serveur,
 * sans se fier au seul proxy (cf. avertissement Next.js sur les Server
 * Functions, accessibles par POST direct en dehors de son matcher).
 */
export async function requireCabinetMember(): Promise<CabinetContext> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/connexion");
  }

  const { data: membership, error } = await supabase
    .from("cabinet_members")
    .select("cabinet_id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (error) {
    throw new Error(`Lecture de l'appartenance au cabinet impossible : ${error.message}`);
  }

  if (!membership) {
    redirect("/cabinet/bienvenue");
  }

  return { supabase, user, cabinetId: membership.cabinet_id as string };
}

export type PlatformAdminContext = {
  supabase: SupabaseClient;
  user: User;
};

export async function requirePlatformAdmin(): Promise<PlatformAdminContext> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/connexion");
  }

  const { data: admin, error } = await supabase
    .from("platform_admins")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (error) {
    throw new Error(`Lecture des droits de supervision impossible : ${error.message}`);
  }

  if (!admin) {
    redirect("/cabinet");
  }

  return { supabase, user };
}
