import { Espace } from "@/components/espace/espace";
import { requireEquipe } from "@/lib/auth/guards";

export default async function EquipeLayout({ children }: { children: React.ReactNode }) {
  return (
    <Espace
      personne={await requireEquipe()}
      accueil="/equipe"
      titre="Espace opérationnel"
      liens={[
        { href: "/equipe", label: "Dossiers" },
        { href: "/equipe/cabinets", label: "Cabinets" },
      ]}
    >
      {children}
    </Espace>
  );
}
