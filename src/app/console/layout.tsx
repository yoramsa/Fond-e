import { Cadre } from "@/components/espace/cadre";
import { Compte } from "@/components/espace/compte";
import { Icone } from "@/components/ui/icone";
import { requirePlatformAdmin } from "@/lib/auth/guards";
import { incidentsActuels } from "@/lib/supervision";
import styles from "./layout.module.css";

export default async function ConsoleLayout({ children }: { children: React.ReactNode }) {
  const personne = await requirePlatformAdmin();
  const incidents = (await incidentsActuels()).filter(({ resolu }) => !resolu).length;
  return (
    <Cadre
      ton="supervision"
      accueil="/console"
      entrees={[
        { href: "/console", label: "Audit métier", court: "Audit", icone: "book-open-text" },
        { href: "/console/incidents", label: "Incidents", icone: "warning-octagon", nombre: incidents },
        { href: "/console/technique", label: "Journal technique", court: "Technique", icone: "terminal-window" },
        { href: "/console/traitements", label: "Traitements", court: "Lectures", icone: "scan" },
        { href: "/console/regles", label: "Règles", icone: "scales" },
        { href: "/console/dossiers", label: "Dossiers et cabinets", icone: "folder-simple", secondaire: true },
        { href: "/console/equipe", label: "Membres", icone: "users-three", secondaire: true },
      ]}
      note={
        <p className={styles.note}>
          <Icone nom="eye" />
          Consultation seule. Les fichiers ne s&apos;ouvrent pas ici.
        </p>
      }
      compte={
        <Compte
          personne={personne}
          accueil="/console"
          nom="Administration"
          vers="haut"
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
