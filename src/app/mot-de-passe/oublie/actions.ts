"use server";

import { signerOrdre } from "@/lib/ordre";
import { clientAnonyme } from "@/lib/supabase/anonyme";

export type OubliState = { envoye: boolean; error: string | null };

/** La réponse est la même que le compte existe ou non : la page ne doit pas permettre de le deviner. */
export async function demanderMotDePasseAction(_avant: OubliState, formData: FormData): Promise<OubliState> {
  const email = String(formData.get("email") ?? "").trim().slice(0, 320);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { envoye: false, error: "Adresse e-mail non valable." };
  const { error } = await clientAnonyme().rpc("demander_mot_de_passe", signerOrdre("demander_mot_de_passe", null, { email }));
  if (error) {
    console.error("[mot de passe] demande échouée", error.code);
    return { envoye: false, error: "Demande non enregistrée. Réessayez dans un instant." };
  }
  return { envoye: true, error: null };
}
