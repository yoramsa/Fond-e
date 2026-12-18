"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type ActivationState = { error: string | null };

export async function activateAction(_prev: ActivationState, formData: FormData): Promise<ActivationState> {
  const tokenHash = String(formData.get("token_hash") ?? "");
  const type = formData.get("type") === "recovery" ? "recovery" : "invite";
  const password = String(formData.get("password") ?? "");
  if (password.length < 12) return { error: "Le mot de passe doit contenir au moins 12 caractères." };
  if (password !== String(formData.get("confirm") ?? "")) return { error: "Les deux mots de passe ne sont pas identiques." };

  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
  if (error) return { error: "Ce lien d'activation a expiré ou a déjà servi. Demandez une nouvelle invitation." };
  const { error: pwError } = await supabase.auth.updateUser({ password });
  if (pwError) return { error: `Mot de passe refusé : ${pwError.message}` };
  redirect("/cabinet/verification");
  return { error: null };
}
