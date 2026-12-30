"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type InvitationFormState = { error: string | null };

/** Le compte n'est créé que si la base reconnaît l'invitation et son adresse. */
export async function accepterInvitationAction(
  _avant: InvitationFormState,
  formData: FormData
): Promise<InvitationFormState> {
  const invitation = String(formData.get("invitation") ?? "");
  const nom = String(formData.get("nom") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!nom) return { error: "Indiquez votre nom." };
  if (password.length < 12) return { error: "Le mot de passe doit contenir au moins 12 caractères." };

  const supabase = await createClient();
  const { data } = await supabase.rpc("lire_invitation", { p_jeton: invitation });
  const email = data?.[0]?.email;
  if (!email) return { error: "Cette invitation n'est plus valable. Demandez-en une nouvelle à la personne qui vous a invité." };

  const compte = { email, password };
  const { data: inscription, error } = await supabase.auth.signUp({
    ...compte,
    options: { data: { full_name: nom.slice(0, 120), invitation } },
  });
  if (error) {
    console.error("[invitation] création du compte", error.status, error.code);
    return {
      error:
        error.code === "weak_password"
          ? "Mot de passe trop simple ou déjà connu. Choisissez-en un autre."
          : "Impossible de créer le compte pour le moment. Réessayez dans un instant.",
    };
  }
  if (!inscription.session && (await supabase.auth.signInWithPassword(compte)).error) redirect("/connexion");
  redirect("/");
}
