import { Espace } from "@/components/espace/espace";
import { requirePlatformAdmin } from "@/lib/auth/guards";

export default async function ConsoleLayout({ children }: { children: React.ReactNode }) {
  return (
    <Espace
      personne={await requirePlatformAdmin()}
      accueil="/console"
      titre="Console de supervision"
      liens={[
        { href: "/console/equipe", label: "Membres" },
        { href: "/console/regles", label: "Règles" },
      ]}
    >
      {children}
    </Espace>
  );
}
