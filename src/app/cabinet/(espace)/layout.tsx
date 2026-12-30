import { Cadre } from "@/components/espace/cadre";
import { Compte } from "@/components/espace/compte";
import { requireCabinetMember } from "@/lib/auth/guards";

export default async function CabinetLayout({ children }: { children: React.ReactNode }) {
  const personne = await requireCabinetMember();
  const nom = personne.cabinet?.nom ?? "Mon cabinet";
  return (
    <Cadre
      lieu={nom}
      accueil="/cabinet"
      entrees={[
        { href: "/cabinet", label: "Vue d'ensemble", court: "Accueil", icone: "house-simple" },
        { href: "/cabinet/formalites", label: "Formalités", icone: "folder-simple", aussi: "/cabinet/dossiers" },
        { href: "/cabinet/clients", label: "Clients", icone: "users" },
        { href: "/cabinet/societes", label: "Sociétés", icone: "buildings" },
        { href: "/cabinet/documents", label: "Documents", icone: "files" },
      ]}
      recherche={{ page: "/cabinet/formalites", quoi: "Client, société, référence, SIREN" }}
      compte={<Compte personne={personne} accueil="/cabinet" nom={personne.cabinet?.moi ?? nom} liens={[{ href: "/cabinet/collaborateurs", label: "Collaborateurs" }]} />}
    >
      {children}
    </Cadre>
  );
}
