"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { validateTaskAction, ignorePieceAction } from "../actions";

const back = (id: string) => `/cabinet/dossiers/${id}/actions`;
const fail = (id: string, err: unknown): never =>
  redirect(`${back(id)}?err=${encodeURIComponent((err instanceof Error ? err.message : "Enregistrement impossible.").slice(0, 160))}`);

async function run(id: string, job: () => Promise<void>, to = back(id)) {
  try {
    await job();
  } catch (err) {
    fail(id, err);
  }
  redirect(to);
}

export async function confirmSignatureAction(dossierId: string, taskId: string) {
  await run(dossierId, async () => {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const { data: m } = await supabase.from("cabinet_members").select("full_name").eq("user_id", user?.id ?? "").maybeSingle();
    const date = new Date().toLocaleString("fr-FR", { timeZone: "Europe/Paris" });
    await validateTaskAction(dossierId, taskId, true, `Confirmation visuelle de la signature de la lettre de mission (sans vérification cryptographique), par ${m?.full_name ?? "un membre du cabinet"}, le ${date}. Aucun document rattaché.`);
  });
}

export async function validateAction(dossierId: string, taskId: string) {
  await run(dossierId, () => validateTaskAction(dossierId, taskId, true));
}

export async function confirmReceptionAction(dossierId: string, taskId: string) {
  await run(dossierId, async () => {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const { data: m } = await supabase.from("cabinet_members").select("full_name").eq("user_id", user?.id ?? "").maybeSingle();
    const date = new Date().toLocaleString("fr-FR", { timeZone: "Europe/Paris" });
    await validateTaskAction(dossierId, taskId, true, `Réception des statuts signés confirmée par ${m?.full_name ?? "un membre du cabinet"}, le ${date}. Aucune signature électronique n'a été vérifiée par Légalgo.`);
  });
}

export async function discardAction(dossierId: string, pieceId: string) {
  await run(dossierId, () => ignorePieceAction(dossierId, pieceId));
}
