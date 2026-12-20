"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { validateTaskAction, ignorePieceAction } from "../actions";

const back = (id: string) => `/cabinet/dossiers/${id}/traiter`;

export async function confirmSignatureAction(dossierId: string, taskId: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { data: m } = await supabase.from("cabinet_members").select("full_name").eq("user_id", user?.id ?? "").maybeSingle();
  const date = new Date().toLocaleString("fr-FR", { timeZone: "Europe/Paris" });
  await validateTaskAction(dossierId, taskId, true, `Confirmation visuelle de la signature de la lettre de mission (sans vérification cryptographique), par ${m?.full_name ?? "un membre du cabinet"}, le ${date}. Aucun document rattaché.`);
  redirect(back(dossierId));
}

export async function validateAction(dossierId: string, taskId: string) {
  await validateTaskAction(dossierId, taskId, true);
  redirect(back(dossierId));
}

export async function discardAction(dossierId: string, pieceId: string) {
  await ignorePieceAction(dossierId, pieceId);
  redirect(back(dossierId));
}
