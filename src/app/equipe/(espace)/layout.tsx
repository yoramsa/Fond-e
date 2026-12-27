import type { Metadata } from "next";
import { Cadre } from "@/components/espace/cadre";
import { Compte } from "@/components/espace/compte";
import { requireEquipe } from "@/lib/auth/guards";
import { compterFile, suiviAJour } from "@/lib/suivi";

export const metadata: Metadata = { title: "Espace Légalgo" };

export default async function EquipeLayout({ children }: { children: React.ReactNode }) {
  const personne = await requireEquipe();
  await suiviAJour();
  const comptes = await compterFile(personne, {});
  const nombre = (cote: readonly string[]) =>
    comptes.filter(({ attendu }) => cote.includes(attendu)).reduce((somme, compte) => somme + compte.nombre, 0);
  return (
    <Cadre
      lieu="Espace équipe"
      accueil="/equipe"
      entrees={[
        { href: "/equipe", label: "À traiter", icone: "tray", nombre: nombre(["equipe"]) },
        { href: "/equipe/attente", label: "En attente", icone: "hourglass" },
        { href: "/equipe/dossiers", label: "Dossiers", icone: "folder" },
        { href: "/equipe/cabinets", label: "Cabinets", icone: "buildings" },
      ]}
      recherche={{ page: "/equipe/dossiers", quoi: "Client, société, cabinet, référence" }}
      compte={<Compte personne={personne} accueil="/equipe" nom={personne.equipe.nom} />}
    >
      {children}
    </Cadre>
  );
}
