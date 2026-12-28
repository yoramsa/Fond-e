import type { Metadata } from "next";
import Link from "@/components/ui/lien";
import { Filtres } from "@/components/espace/filtres";
import { adresse } from "@/components/espace/pagination";
import { Chaine } from "@/components/supervision/chaine";
import { Fiche } from "@/components/supervision/fiche";
import styles from "@/components/supervision/supervision.module.css";
import { Icone } from "@/components/ui/icone";
import { Badge } from "@/components/ui/signature";
import { Vide } from "@/components/ui/vide";
import { nomDossier } from "@/lib/adresses";
import { requirePlatformAdmin } from "@/lib/auth/guards";
import { formatDateTime, formatHeure, jourRelatif, pluriel } from "@/lib/format";
import { lireIncidents, lireRecherche, type Incident } from "@/lib/supervision";

export const metadata: Metadata = { title: "Incidents" };

const AGIR = { equipe: "Une personne de l'équipe doit agir", auteur: "La personne qui déposait doit réessayer" } as const;
const MONTRES = 100;

export default async function IncidentsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { supabase } = await requirePlatformAdmin();
  const parametres = await searchParams;
  const recherche = lireRecherche(parametres);
  const { q, jour, cabinet } = recherche;
  const [incidents, cabinets] = await Promise.all([lireIncidents(supabase, recherche), supabase.from("cabinets").select("id, name").order("name").limit(1000)]);
  const enCours = incidents.filter(({ resolu }) => !resolu);
  const resolus = incidents.filter(({ resolu }) => resolu);
  const demande = incidents.find(({ id }) => id === parametres.e);
  const choisi = demande ?? enCours[0] ?? resolus[0];
  const filtres = { q, jour, cabinet };

  const carte = (incident: Incident) => (
    <Link
      key={incident.id}
      href={adresse("/console/incidents", { ...filtres, e: incident.id })}
      scroll={false}
      className={styles.incident}
      aria-current={incident === choisi ? "true" : undefined}
    >
      <h3>{incident.titre}</h3>
      <Badge ton={incident.resolu ? "termine" : "alerte"}>{incident.resolu ? "Résolu" : "À examiner"}</Badge>
      <p>
        {nomDossier(incident.dossier)}
        {incident.fichier ? `, « ${incident.fichier} »` : ""}. {incident.resume}
      </p>
      <time dateTime={incident.date}>
        {jourRelatif(incident.date)}, {formatHeure(incident.date)}
      </time>
      <Icone nom="arrow-right" />
      {incident.resolu || incident.chaine.length === 0 ? null : <Chaine pas={incident.chaine} />}
    </Link>
  );

  return (
    <div className={`${styles.page} ${choisi ? "" : styles.seule} ${demande ? styles.ouverte : ""}`}>
      <section className={styles.liste}>
        <h1>{enCours.length === 0 ? "Aucun incident en cours" : `${pluriel(enCours.length, "incident", "incidents")} en cours`}</h1>
        <div className={styles.filtres}>
          <Filtres
            valeur={q}
            placeholder="Dossier, fichier ou identifiant"
            date={jour}
            choix={[{ nom: "cabinet", label: "Cabinet", valeur: cabinet, options: (cabinets.data ?? []).map(({ id, name }) => ({ valeur: id, label: name })) }]}
          />
        </div>
        {incidents.length === 0 ? (
          <Vide icone="shield-check" titre={q || jour || cabinet ? "Rien ne correspond" : "Tout fonctionne"}>
            <p>{q || jour || cabinet ? "Essayez un autre nom, un autre jour, ou l'identifiant complet." : "Les envois et les lectures aboutissent. Un incident s'afficherait ici."}</p>
          </Vide>
        ) : null}
        {enCours.length > 0 ? <div className={styles.incidents}>{enCours.slice(0, MONTRES).map(carte)}</div> : null}
        {resolus.length > 0 ? <h2 className={styles.jour}>Résolus</h2> : null}
        {resolus.length > 0 ? <div className={styles.incidents}>{resolus.slice(0, MONTRES).map(carte)}</div> : null}
      </section>
      {choisi ? (
        <Fiche
          quand={`${nomDossier(choisi.dossier)}, ${choisi.dossier.ref}`}
          titre={choisi.titre}
          agir={choisi.agir ? AGIR[choisi.agir] : null}
          retour={adresse("/console/incidents", filtres)}
          lignes={[
            ["Quand", formatDateTime(choisi.date)],
            ["Ce qui s'est passé", choisi.passe],
            ["Pourquoi", choisi.pourquoi],
            ["Ce que Légalgo a fait", choisi.fait],
            ["Conséquence", choisi.consequence],
            [
              "Dossier",
              <Link key="dossier" href={`/console/dossiers/${choisi.dossierId}${choisi.documentId ? `/documents/${choisi.documentId}` : ""}`} className="lien">
                {choisi.documentId ? "Voir ce que le moteur a fait" : "Voir le dossier"}
              </Link>,
            ],
          ]}
          technique={choisi.technique}
        />
      ) : null}
    </div>
  );
}
