"use server";

import { redirect } from "next/navigation";
import type { Route } from "next";
import { pageDeRetour } from "@/lib/auth/suite";
import { createClient } from "@/lib/supabase/server";

export type AuthFormState = {
  error: string | null;
};

export async function signInAction(
  _prevState: AuthFormState,
  formData: FormData
): Promise<AuthFormState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!email || !password) {
    return { error: "Merci de renseigner votre e-mail et votre mot de passe." };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    return { error: "E-mail ou mot de passe incorrect." };
  }

  const suite = pageDeRetour(formData.get("next"));
  // Un second code à donner : la page demandée attend. Si cette lecture échoue, chaque page le vérifie de toute façon.
  const { data: requis } = await supabase.rpc("second_facteur_requis");
  const verifier = requis === "installer" || requis === "saisir";
  redirect((verifier ? `/verification?next=${encodeURIComponent(suite)}` : suite) as Route);
}
