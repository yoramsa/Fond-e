import Link from "@/components/ui/lien";
import { titreCourt } from "@/components/demande/titres";
import { Copier } from "@/components/equipe/copier";
import { RAPPEL, RAPPEL_CABINET } from "@/components/equipe/messages";
import liste from "@/components/espace/liste.module.css";
import { adresse, lirePage, Pagination } from "@/components/espace/pagination";
import { ReglagesEnvois } from "@/components/courrier/reglages";
import { Icone } from "@/components/ui/icone";
import { Vide } from "@/components/ui/vide";
import { adresseDossier, nomDossier } from "@/lib/adresses";
import { lireReglagesCourrier } from "@/lib/courriers";
import { chargerDossiers } from "@/lib/dossiers";
import { anciennete, depuis, insecable, pluriel } from "@/lib/format";
import { attente } from "@/lib/points";
import { compterFile, equipeAJour, lireFile, PAR_PAGE } from "@/lib/suivi";
import styles from "./page.module.css";

export default async function EnAttentePage({ searchParams }: { searchParams: Promise<{ chez?: string; page?: string }> }) {
  const { personne } = await equipeAJour();
  const parametres = await searchParams;
  const chez = parametres.chez === "client" || parametres.chez === "cabinet" ? parametres.chez : undefined;
  const page = lirePage(parametres.page);
  const [comptes, { lignes, total }, organismes, reglages] = await Promise.all([
    compterFile(personne, {}),
    lireFile(personne, { attendu: chez ?? ["client", "cabinet"], page }, "priorite"),
    lireFile(personne, { attendu: "organisme", page: 1, taille: 50 }, "priorite"),
    lireReglagesCourrier(personne.supabase),
  ]);
  const charges = await chargerDossiers(personne.supabase, lignes.map(({ id }) => id));
  const nombre = (cote: string) => comptes.filter(({ attendu }) => attendu === cote).reduce((n, c) => n + c.nombre, 0);
  const clients = nombre("client");
  const cabinets = nombre("cabinet");

  const presentees = lignes.flatMap((ligne) => {
    const charge = charges.get(ligne.id);
    if (!charge || (ligne.attendu !== "client" && ligne.attendu !== "cabinet")) return [];
    return [{ ...ligne, cote: ligne.attendu, ...attente(charge, ligne.attendu, ligne.depuis) }];
  });
  const groupes = [
    { titre: "À relancer", note: "Sans relance, ils risquent de s'arrêter", lignes: presentees.filter(({ relancer }) => relancer) },
    { titre: "Dans les temps", note: "Rien à faire", lignes: presentees.filter(({ relancer }) => !relancer) },
  ];

  return (
    <div className={liste.page}>
      <div className={liste.tete}>
        <h1>{clients + cabinets === 0 ? "Aucun dossier en attente" : `${pluriel(clients + cabinets, "dossier", "dossiers")} en attente`}</h1>
        <nav className={liste.onglets} aria-label="Qui on attend">
          {[
            { cle: undefined, label: "Tous" },
            { cle: "client", label: `Clients ${clients}` },
            { cle: "cabinet", label: `Cabinets ${cabinets}` },
          ].map(({ cle, label }) => (
            <Link key={label} href={adresse("/equipe/attente", { chez: cle })} aria-current={cle === chez ? "page" : undefined}>
              {label}
            </Link>
          ))}
        </nav>
      </div>
      {organismes.lignes.length > 0 && !chez && page === 1 ? (
        <section className={styles.groupe}>
          <h2>
            Chez un organisme
            <small>Légalgo n&apos;y est pas relié : regardez chaque jour</small>
          </h2>
          <ul className={styles.temps}>
            {organismes.lignes.map((ligne) => (
              <li key={ligne.id}>
                <Link href={adresseDossier(ligne.id)} className={styles.nom}>
                  <b>{nomDossier(ligne)}</b>
                  <small>{ligne.cabinet}</small>
                </Link>
                <div className={styles.quoi}>
                  <small>{ligne.etape}</small>
                  <span>{ligne.libelle}</span>
                </div>
                <p className={styles.signe}>
                  <Icone nom="clock" />
                  {depuis(ligne.depuis)}
                </p>
                <span className={liste.age}>{anciennete(ligne.depuis)}</span>
              </li>
            ))}
          </ul>
          {organismes.total > organismes.lignes.length ? (
            <Link href={adresse("/equipe/dossiers", { etat: "attente" })} className="lien">
              Voir les {organismes.total} dossiers
            </Link>
          ) : null}
        </section>
      ) : null}
      {presentees.length === 0 && (organismes.total === 0 || chez) ? (
        <Vide icone="hourglass" titre="Personne n'est attendu">
          <p>Quand une demande est validée, le dossier attend ici la réponse du client ou du cabinet.</p>
          <Link href="/equipe" className="lien">
            Voir les dossiers à traiter
          </Link>
        </Vide>
      ) : null}
      {groupes.map((groupe, i) =>
        groupe.lignes.length === 0 ? null : (
          <section key={groupe.titre} className={styles.groupe}>
            <h2>
              {groupe.titre}
              <small>{groupe.note}</small>
            </h2>
            <ul className={i === 0 ? styles.relancer : styles.temps}>
              {groupe.lignes.map((ligne) => (
                <li key={ligne.id}>
                  <Link href={adresseDossier(ligne.id)} className={styles.nom}>
                    <b>{nomDossier(ligne)}</b>
                    <small>{ligne.cote === "client" ? ligne.client_full_name : ligne.cabinet}</small>
                  </Link>
                  <div className={styles.quoi}>
                    <small>{ligne.cote === "client" ? "Client" : "Cabinet"}</small>
                    <span>{insecable(ligne.element ? titreCourt(ligne.element) : ligne.manque)}</span>
                  </div>
                  <p className={ligne.relancer ? styles.alerte : styles.signe}>
                    <Icone nom={ligne.relancer ? "warning-circle" : "clock"} />
                    {ligne.texte}
                  </p>
                  <span className={liste.age}>{anciennete(ligne.depuis)}</span>
                  {ligne.relancer ? (
                    <span className={styles.action}>
                      <Copier texte={ligne.cote === "client" ? RAPPEL : RAPPEL_CABINET(nomDossier(ligne))} label="Copier un rappel" />
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          </section>
        )
      )}
      <Pagination
        page={page}
        total={total}
        parPage={PAR_PAGE}
        lien={(cible) => adresse("/equipe/attente", { chez, page: cible > 1 ? String(cible) : undefined })}
      />
      <ReglagesEnvois reglages={reglages} />
    </div>
  );
}
