import type { Metadata } from "next";
import { requireCabinetMember } from "@/lib/auth/guards";
import { NouvelleFormalite } from "./form";

export const metadata: Metadata = { title: "Confier une formalité" };

export default async function NouvelleFormalitePage() {
  const { supabase, cabinetId } = await requireCabinetMember();
  const { data: formalites, error } = await supabase.from("formality_types").select("code, label").order("label");
  if (error) throw new Error(`Lecture des formalités impossible : ${error.message}`);
  return <NouvelleFormalite cabinetId={cabinetId} formalites={formalites} />;
}
