import { Compte } from "@/components/espace/compte";
import { Entete } from "@/components/espace/entete";
import { requireCabinetMember } from "@/lib/auth/guards";

export default async function CabinetLayout({ children }: { children: React.ReactNode }) {
  const personne = await requireCabinetMember();
  const { data: cabinet } = await personne.supabase.from("cabinets").select("name").eq("id", personne.cabinetId).single();
  return (
    <Entete
      compte={
        <Compte
          personne={personne}
          accueil="/cabinet"
          nom={cabinet?.name ?? "Mon cabinet"}
          vers="bas"
        />
      }
    >
      {children}
    </Entete>
  );
}
