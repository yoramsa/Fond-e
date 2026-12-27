import type { Metadata } from "next";
import Link from "@/components/ui/lien";
import fiche from "@/components/dossier/fiche.module.css";
import { Filtres } from "@/components/espace/filtres";
import { adresse, lirePage, Pagination } from "@/components/espace/pagination";
import styles from "@/components/supervision/supervision.module.css";
import { Icone } from "@/components/ui/icone";
import { Vide } from "@/components/ui/vide";
import { nomDossier } from "@/lib/adresses";
import { requirePlatformAdmin } from "@/lib/auth/guards";
import { isUuid } from "@/lib/engine/documents";
import { formatDate, pluriel } from "@/lib/format";
import { motsDuDossier } from "@/lib/supervision";

export const metadata: Metadata = { title: "Dossiers et cabinets" };
const PAR_PAGE = 50;

export default async function DossiersSupervisesPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { supabase } = await requirePlatformAdmin();
  const parametres = await searchParams;
  const q = String(parametres.q ?? "").trim().slice(0, 100);
  const page = lirePage(parametres.page);
  let requete = supabase.from("dossiers").select("id, ref, client_full_name, company_name, formality_type, cabinet_id, created_at", { count: "exact" });
  if (isUuid(q)) requete = requete.eq("id", q);
  else for (const filtre of await motsDuDossier(supabase, q)) requete = requete.or(filtre);
  const [dossiers, cabinets] = await Promise.all([
    requete.order("created_at", { ascending: false }).order("id").range((page - 1) * PAR_PAGE, page * PAR_PAGE - 1),
    supabase.from("cabinets").select("id, name, created_at, dossiers(count)").order("name").limit(1000),
  ]);
  if ((dossiers.error && dossiers.error.code !== "PGRST103") || cabinets.error) throw new Error("Lecture des dossiers impossible.");
  const total = dossiers.count ?? 0;
  const cabinetDe = new Map(cabinets.data.map(({ id, name }) => [id, name]));
  return (
    <div className={`${styles.page} ${styles.seule}`}>
      <section className={styles.liste}>
        <h1>Dossiers</h1>
        <div className={styles.filtres}>
          <Filtres valeur={q} placeholder="Client, société, cabinet, référence ou identifiant" />
        </div>
        <p className={styles.compte}>{pluriel(total, "dossier", "dossiers")}</p>
        {total === 0 ? (
          <Vide icone="folder" titre="Aucun dossier trouvé" />
        ) : (
          <ul>
            {(dossiers.data ?? []).map((dossier) => (
              <li key={dossier.id} className={fiche.groupe}>
                <Link href={`/console/dossiers/${dossier.id}`} className={fiche.ligne}>
                  <span>
                    <b>{nomDossier(dossier)}</b>
                    <small>
                      {dossier.client_full_name}, {dossier.ref}
                    </small>
                  </span>
                  <span className="doux petit">
                    {cabinetDe.get(dossier.cabinet_id)}, {formatDate(dossier.created_at)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <Pagination page={page} total={total} parPage={PAR_PAGE} lien={(cible) => adresse("/console/dossiers", { q, page: cible > 1 ? String(cible) : undefined })} />
        <br />
        <details className={fiche.groupe}>
          <summary>
            Cabinets ({cabinets.data.length})
            <span />
            <Icone nom="caret-down" />
          </summary>
          <ul>
            {cabinets.data.map((cabinet) => (
              <li key={cabinet.id} className={fiche.ligne}>
                <span>
                  <b>{cabinet.name}</b>
                  <small>Créé le {formatDate(cabinet.created_at)}</small>
                </span>
                <span className="doux petit">{pluriel(cabinet.dossiers[0]?.count ?? 0, "dossier", "dossiers")}</span>
              </li>
            ))}
          </ul>
        </details>
      </section>
    </div>
  );
}
