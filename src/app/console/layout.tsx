import { Cadre } from "@/components/espace/cadre";
import { Compte } from "@/components/espace/compte";
import { requirePlatformAdmin } from "@/lib/auth/guards";
import { incidentsActuels } from "@/lib/supervision";

export default async function ConsoleLayout({ children }: { children: React.ReactNode }) {
  const personne = await requirePlatformAdmin();
  const incidents = (await incidentsActuels()).filter(({ resolu }) => !resolu).length;
  return (
    <Cadre
      lieu="Supervision"
      accueil="/console"
      entrees={[
        { href: "/console/incidents", label: "Incidents", icone: "warning-octagon", nombre: incidents },
        { href: "/console", label: "Journal d'audit", court: "Audit", icone: "book-open-text" },
        { href: "/console/regles", label: "Règles métier", court: "Règles", icone: "scales" },
        { href: "/console/traitements", label: "Traitements", court: "Lectures", icone: "scan" },
        { href: "/console/technique", label: "Journal technique", court: "Technique", icone: "terminal-window" },
        { href: "/console/dossiers", label: "Dossiers", icone: "folder-simple", secondaire: true },
        { href: "/console/equipe", label: "Membres", icone: "users-three", secondaire: true },
      ]}
      recherche={{ page: "/console", quoi: "Dossier, opération ou identifiant" }}
      compte={
        <Compte
          personne={personne}
          accueil="/console"
          nom="Administration"
          liens={[
            { href: "/console/dossiers", label: "Dossiers et cabinets" },
            { href: "/console/equipe", label: "Membres" },
          ]}
        />
      }
    >
      {children}
    </Cadre>
  );
}
