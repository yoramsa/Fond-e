import type { Route } from "next";
import { notFound } from "next/navigation";
import { Icone } from "@/components/ui/icone";
import Link from "@/components/ui/lien";
import type { NomIcone } from "@/components/ui/noms";
import { nomDossier } from "@/lib/adresses";
import { isUuid } from "@/lib/engine/documents";
import styles from "./page.module.css";

/** Ce que contient une formalité, au-delà de l'essentiel. Chaque espace a sa page et ne se charge qu'à l'ouverture. */
export const ESPACES = [
  { cle: "documents", label: "Documents", icone: "files" },
  { cle: "suivi", label: "Suivi des actions", icone: "clock-counter-clockwise" },
  { cle: "echanges", label: "Demandes et échanges", icone: "chat-centered-text" },
  { cle: "informations", label: "Informations et notes", icone: "note-pencil" },
] as const satisfies readonly { cle: string; label: string; icone: NomIcone }[];
export type CleEspace = (typeof ESPACES)[number]["cle"];

export const adresseEspace = (id: string, cle?: CleEspace) => `/cabinet/dossiers/${id}${cle ? `/${cle}` : ""}` as Route;

export async function lireId(params: Promise<{ id: string }>): Promise<string> {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  return id;
}

/** Le cadre d'un espace : d'où l'on vient, où l'on est, et sur grand écran les trois autres à portée de main. */
export function Espace({ dossier, cle, children }: { dossier: Parameters<typeof nomDossier>[0] & { id: string; ref: string }; cle: CleEspace; children: React.ReactNode }) {
  return (
    <div className={`${styles.page} ${styles.espace}`}>
      <div className={styles.cote}>
        <Link href={adresseEspace(dossier.id)} className={styles.retour}>
          <Icone nom="arrow-left" />
          <span className="coupe">{nomDossier(dossier)}</span>
          <small className="uni">{dossier.ref}</small>
        </Link>
        <nav aria-label="Contenu de la formalité">
          {ESPACES.map((espace) => (
            <Link key={espace.cle} href={adresseEspace(dossier.id, espace.cle)} aria-current={espace.cle === cle ? "page" : undefined}>
              <Icone nom={espace.icone} />
              {espace.label}
            </Link>
          ))}
        </nav>
      </div>
      <div className={styles.contenu}>
        <h1>{ESPACES.find((espace) => espace.cle === cle)!.label}</h1>
        {children}
      </div>
    </div>
  );
}
