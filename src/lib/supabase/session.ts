import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "./server";

/** Session cabinet, lue une seule fois par requête (layout et page la partagent). */
export const getCabinetSession = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal && aal.currentLevel !== "aal2") redirect("/cabinet/verification");

  const { data: member } = await supabase
    .from("cabinet_members")
    .select("full_name, role, cabinet_id, cabinets(name, is_demo)")
    .eq("user_id", user?.id ?? "")
    .maybeSingle();

  return {
    supabase,
    cabinetId: (member?.cabinet_id as string | undefined) ?? null,
    fullName: (member?.full_name as string | undefined) ?? "",
    cabinetName: (member as unknown as { cabinets?: { name: string } } | null)?.cabinets?.name ?? "Cabinet",
    isDemo: Boolean((member as unknown as { cabinets?: { is_demo: boolean } } | null)?.cabinets?.is_demo),
    isAdmin: member?.role === "admin",
  };
});
