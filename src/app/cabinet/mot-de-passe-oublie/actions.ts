"use server";

import { headers } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail } from "@/lib/auth/demoAccess";

export type ForgotState = { done: boolean; error: string | null };

async function siteOrigin(): Promise<string> {
  const fixed = process.env.SITE_URL ?? process.env.NEXT_PUBLIC_SITE_URL;
  if (fixed) return fixed.replace(/\/$/, "");
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  const h = await headers();
  return `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
}

export async function forgotPasswordAction(_prev: ForgotState, formData: FormData): Promise<ForgotState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { done: false, error: "Adresse e-mail invalide." };

  try {
    const admin = createAdminClient();
    const gen = await admin.auth.admin.generateLink({ type: "recovery", email });
    if (!gen.error && gen.data?.user) {
      const { data: member } = await admin
        .from("cabinet_members")
        .select("user_id")
        .eq("user_id", gen.data.user.id)
        .eq("active", true)
        .maybeSingle();
      if (member) {
        const origin = await siteOrigin();
        const link = `${origin}/cabinet/activation?token_hash=${encodeURIComponent(gen.data.properties.hashed_token)}&type=recovery`;
        await sendEmail(
          email,
          "Réinitialiser votre mot de passe Légalgo",
          `<p>Bonjour,</p>
           <p>Vous avez demandé à réinitialiser votre mot de passe Légalgo.</p>
           <p><a href="${link}">Choisir un nouveau mot de passe</a> (lien à usage unique)</p>
           <p>Si vous n'êtes pas à l'origine de cette demande, ignorez ce message : votre mot de passe reste inchangé.</p>`
        );
      }
    }
  } catch (e) {
    console.error("mot de passe oublié", e);
  }
  return { done: true, error: null };
}
