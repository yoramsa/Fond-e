import "server-only";
import { createAdminClient } from "../supabase/admin";

const DEMO_SLUG = "demonstration";

/** Cabinet de démonstration : séparé des cabinets réels, données fictives uniquement. */
export async function ensureDemoCabinet(): Promise<string> {
  const admin = createAdminClient();
  const { data: existing } = await admin.from("cabinets").select("id").eq("slug", DEMO_SLUG).maybeSingle();
  if (existing) return existing.id as string;
  const { data, error } = await admin
    .from("cabinets")
    .insert({ name: "Cabinet de démonstration", slug: DEMO_SLUG, is_demo: true, active: true })
    .select("id")
    .single();
  if (error || !data) throw new Error(`Création de l'espace de démonstration impossible : ${error?.message}`);
  return data.id as string;
}

export async function sendEmail(to: string, subject: string, html: string): Promise<boolean> {
  const key = process.env.RESEND_API_KEY;
  if (!key) return false;
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({ from: process.env.EMAIL_FROM ?? "Légalgo <onboarding@resend.dev>", to, subject, html }),
  });
  if (!res.ok) console.error("invitation e-mail", res.status, await res.text());
  return res.ok;
}

/**
 * Invite une personne dans l'espace de démonstration. Elle choisit elle-même
 * son mot de passe puis configure sa double authentification à la première
 * connexion : Légalgo ne connaît jamais ses identifiants.
 */
export async function inviteToDemo(email: string, fullName: string, origin: string): Promise<{ sent: boolean; link: string | null }> {
  const admin = createAdminClient();
  const cabinetId = await ensureDemoCabinet();

  let gen = await admin.auth.admin.generateLink({ type: "invite", email });
  let type: "invite" | "recovery" = "invite";
  if (gen.error) {
    gen = await admin.auth.admin.generateLink({ type: "recovery", email });
    type = "recovery";
  }
  if (gen.error || !gen.data?.user) throw new Error(`Invitation impossible : ${gen.error?.message ?? "erreur inconnue"}`);

  const { data: member } = await admin.from("cabinet_members").select("cabinet_id").eq("user_id", gen.data.user.id).maybeSingle();
  if (member && member.cabinet_id !== cabinetId) throw new Error("Cette adresse appartient déjà à un cabinet réel : utilisez une autre adresse pour la démonstration.");
  if (!member) {
    const { error } = await admin.from("cabinet_members").insert({ user_id: gen.data.user.id, cabinet_id: cabinetId, full_name: fullName || email, role: "admin", active: true });
    if (error) throw new Error(`Ajout au cabinet de démonstration impossible : ${error.message}`);
  }

  const link = `${origin}/cabinet/activation?token_hash=${encodeURIComponent(gen.data.properties.hashed_token)}&type=${type}`;
  const sent = await sendEmail(
    email,
    "Votre accès à la démonstration Légalgo",
    `<p>Bonjour${fullName ? ` ${fullName}` : ""},</p>
     <p>Un espace de démonstration Légalgo vous attend. Il ne contient que des données fictives.</p>
     <p><a href="${link}">Activer mon accès</a> (lien valable 24 heures)</p>
     <p>Vous choisirez votre mot de passe, puis configurerez la double authentification avec une application comme Google Authenticator.</p>`
  );
  return { sent, link: sent ? null : link };
}
