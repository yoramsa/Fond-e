import { Espace } from "@/components/espace/espace";
import { requireCabinetMember } from "@/lib/auth/guards";

export default async function CabinetLayout({ children }: { children: React.ReactNode }) {
  const personne = await requireCabinetMember();
  const { data: cabinet } = await personne.supabase
    .from("cabinets")
    .select("name")
    .eq("id", personne.cabinetId)
    .single();
  return (
    <Espace personne={personne} accueil="/cabinet" titre={cabinet?.name ?? ""}>
      {children}
    </Espace>
  );
}
