"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type InscriptionFormState = {
  error: string | null;
  checkEmail: boolean;
};

export async function signUpAction(
  _prevState: InscriptionFormState,
  formData: FormData
): Promise<InscriptionFormState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const fullName = String(formData.get("full_name") ?? "").trim();
  const cabinetName = String(formData.get("cabinet_name") ?? "").trim();

  if (!email || !password || !fullName || !cabinetName) {
    return { error: "Merci de remplir tous les champs.", checkEmail: false };
  }

  if (password.length < 8) {
    return { error: "Le mot de passe doit contenir au moins 8 caractères.", checkEmail: false };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        full_name: fullName,
        cabinet_name: cabinetName,
      },
    },
  });

  if (error) {
    console.error("[signUpAction]", error.status, error.code, error.message);
    const message =
      error.code === "user_already_exists" || error.message.toLowerCase().includes("already")
        ? "Un compte existe déjà avec cet e-mail."
        : "Impossible de créer le compte pour le moment. Réessayez dans un instant.";
    return { error: message, checkEmail: false };
  }

  if (!data.session) {
    // Confirmation par e-mail requise avant toute session active.
    return { error: null, checkEmail: true };
  }

  redirect("/cabinet/bienvenue");
}
