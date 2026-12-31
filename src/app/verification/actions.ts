"use server";

import { redirect } from "next/navigation";
import type { Route } from "next";
import { secondFacteur } from "@/lib/auth/guards";
import { pageDeRetour } from "@/lib/auth/suite";
import { direRefusDuCode } from "@/lib/auth/second-facteur";
import { createClient } from "@/lib/supabase/server";

type Installation = { id: string; image: string; cle: string; adresse: string };
export type EtatInstallation = { installation: Installation | null; erreur: string | null };

/** Prépare un téléphone. Il ne compte qu'une fois son premier code vérifié. */
export async function installerAction(): Promise<EtatInstallation> {
  const etat = await secondFacteur();
  if (etat === null) redirect("/connexion");
  if (etat !== "installer") redirect("/verification");
  const { auth } = await createClient();
  const { data: connus } = await auth.mfa.listFactors();
  // Une installation abandonnée en route : on repart de zéro.
  for (const { id, status } of connus?.all ?? []) if (status !== "verified") await auth.mfa.unenroll({ factorId: id });
  const { data, error } = await auth.mfa.enroll({ factorType: "totp", friendlyName: "Téléphone", issuer: "Légalgo" });
  if (error) {
    console.error("[second code] installation", error.code, error.message);
    return { installation: null, erreur: "L'installation n'a pas pu commencer. Réessayez." };
  }
  const { qr_code, secret, uri } = data.totp;
  const dessin = qr_code.slice(qr_code.indexOf("<svg"));
  return {
    installation: { id: data.id, image: `data:image/svg+xml;base64,${Buffer.from(dessin).toString("base64")}`, cle: secret, adresse: uri },
    erreur: null,
  };
}

/** Vérifie le code : du téléphone en cours d'installation, ou de celui déjà reconnu. */
export async function verifierAction(_avant: { erreur: string | null }, formulaire: FormData): Promise<{ erreur: string | null }> {
  const code = String(formulaire.get("code") ?? "").replace(/\D/g, "");
  if (code.length !== 6) return { erreur: "Le code comporte 6 chiffres." };
  const etat = await secondFacteur();
  if (etat === null) redirect("/connexion");
  if (etat === "saisir" || etat === "installer") {
    const { auth } = await createClient();
    const factorId = etat === "installer" ? String(formulaire.get("telephone") ?? "") : (await auth.mfa.listFactors()).data?.totp[0]?.id;
    if (!factorId) return { erreur: "Vérification impossible. Réessayez." };
    const { error } = await auth.mfa.challengeAndVerify({ factorId, code });
    if (error) {
      // Supabase ferme les sessions sans code quand une autre connexion du même compte donne le sien : il faut se reconnecter.
      if (!(await auth.getUser()).data.user) redirect("/connexion");
      return { erreur: direRefusDuCode(error) };
    }
  }
  redirect(pageDeRetour(formulaire.get("next")) as Route);
}
