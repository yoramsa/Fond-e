import type { Route } from "next";
import { adresse } from "@/components/espace/pagination";
import Link from "@/components/ui/lien";
import { titreCourt } from "@/components/demande/titres";
import { rangEtape } from "@/components/ui/etapes";
import { Icone } from "@/components/ui/icone";
import { MiniRoute } from "@/components/ui/route";
import { nomDossier } from "@/lib/adresses";
import { requireCabinetMember } from "@/lib/auth/guards";
import { chargerDossier } from "@/lib/dossiers";
import { afficherElements, suivreElements } from "@/lib/engine/demandes";
import { depuis, insecable, pluriel } from "@/lib/format";
import { compterFormalites, lireFile, rafraichirSuivi, type LigneFile } from "@/lib/suivi";
import styles from "./page.module.css";

const MONTRES = 5;
/** Les sociétés créées depuis peu sont annoncées ici ; ensuite, elles restent dans les formalités terminées. */
const MONTREES = 3;
const JOURS_ANNONCE = 30;
const recent = (iso: string) => Date.now() - Date.parse(iso) < JOURS_ANNONCE * 86_400_000;

function Groupe({ titre, lignes, total, detail, suite }: { titre: string; lignes: readonly LigneFile[]; total: number; detail: (ligne: LigneFile) => string; suite: "legalgo" | "client" | "vous" }) {
  if (total === 0) return null;
  return (
    <section>
      <h2>{titre}</h2>
      <ul>
        {lignes.slice(0, MONTRES).map((ligne) => (
          <li key={ligne.id}>
            <Link href={`/cabinet/dossiers/${ligne.id}`}>
              <span className={styles.nom}>
                <b>{nomDossier(ligne)}</b>
                {ligne.company_name ? <span>{ligne.client_full_name}</span> : null}
              </span>
              <span className={styles.detail}>{detail(ligne)}</span>
              <MiniRoute rang={rangEtape(ligne.formality_type, ligne.etape)} />
              <Icone nom="caret-right" />
            </Link>
          </li>
        ))}
      </ul>
      {total > MONTRES ? (
        <Link href={{ pathname: "/cabinet/formalites", query: { etat: suite } }} className="lien">
          Voir les {total}
        </Link>
      ) : null}
    </section>
  );
}

export default async function CabinetPage() {
  const personne = await requireCabinetMember();
  await rafraichirSuivi(personne);
  const lire = (filtres: Partial<Parameters<typeof lireFile>[1]>) =>
    lireFile(personne, { cabinet: personne.cabinetId, page: 1, ...filtres }, "cabinet");
  const [vous, legalgo, client, termine, compte] = await Promise.all([
    lire({ aVous: true }),
    lire({ aVous: false, attendu: ["equipe", "legalgo", "cabinet"] }),
    lire({ aVous: false, attendu: "client" }),
    lire({ aVous: false, attendu: "personne" }),
    compterFormalites(personne),
  ]);
  const creees = termine.lignes.filter((ligne) => recent(ligne.depuis)).slice(0, MONTREES);
  const premier = vous.lignes[0];
  const charge = premier ? await chargerDossier(personne.supabase, premier.id, personne.cabinetId) : null;
  const elements = charge
    ? afficherElements(
        charge.dossier.formality_type,
        suivreElements(charge.dossier, charge.evaluation).filter(({ destinataire, etat }) => destinataire === "cabinet" && etat === "attendu")
      )
    : [];
  const question = elements.find(({ type, choix }) => type === "choix" && choix) ?? elements[0];
  const aucun = vous.total + legalgo.total + client.total + termine.total === 0;

  const liste = (etat: string) => adresse("/cabinet/formalites", { etat });
  const reperes: { label: string; nombre: number; href: Route; alerte?: true }[] = [
    { label: "en cours", nombre: compte.toutes - compte.termine, href: liste("encours") },
    { label: "chez Légalgo", nombre: compte.legalgo, href: liste("legalgo") },
    { label: compte.client > 1 ? "chez vos clients" : "chez votre client", nombre: compte.client, href: liste("client") },
    { label: `sans réponse depuis ${pluriel(compte.delai, "jour", "jours")}`, nombre: compte.sans_reponse, href: liste("attente"), alerte: true },
    { label: compte.echeances > 1 ? "échéances sous 30 jours" : "échéance sous 30 jours", nombre: compte.echeances, href: adresse("/cabinet/societes", { tri: "echeance" }), alerte: true },
    { label: compte.termine > 1 ? "terminées" : "terminée", nombre: compte.termine, href: liste("termine") },
  ];

  const confier = (
    <Link href="/cabinet/dossiers/nouveau" className={`btn ${premier ? "btn2" : "btn1"}`}>
      <Icone nom="plus" />
      Confier une formalité
    </Link>
  );
  return (
    <div className={styles.page}>
      <div className={styles.tete}>
        <h1>
          {insecable(
            aucun
              ? "Confiez votre première formalité"
              : vous.total === 0
                ? "Tout avance, vous n'avez rien à faire"
                : vous.total === 1
                  ? "Un seul dossier a besoin de vous"
                  : `${vous.total} dossiers ont besoin de vous`
          )}
        </h1>
        {aucun ? null : <div className="ordi">{confier}</div>}
      </div>

      {aucun ? (
        <section className={styles.premier}>
          <ol>
            <li>
              <Icone nom="user-plus" />
              <span>
                <b>Vous donnez trois informations</b>
                Le client, son e-mail, le nom de la société s&apos;il existe.
              </span>
            </li>
            <li>
              <Icone nom="files" />
              <span>
                <b>Vous déposez ce que vous avez</b>
                Légalgo lit, trie et repère ce qui manque.
              </span>
            </li>
            <li>
              <Icone nom="gear-six" />
              <span>
                <b>Légalgo s&apos;occupe de la suite</b>
                Vous suivez l&apos;avancement ici, sans relancer personne.
              </span>
            </li>
          </ol>
          {confier}
        </section>
      ) : null}

      {premier ? (
        <section className={styles.vous} aria-label="À vous">
          <div className={styles.appel}>
            <h2>
              {pluriel(premier.demandes_cabinet, "élément", "éléments")} pour {nomDossier(premier)}
            </h2>
            <p>
              {elements.slice(0, 3).map((element) => titreCourt(element)).join(", ")}
              {elements.length > 3 ? ` et ${pluriel(elements.length - 3, "autre", "autres")}` : ""}.
              {" "}Le reste continue pendant ce temps.
            </p>
            <Link href={`/cabinet/dossiers/${premier.id}/repondre`} className="btn btna">
              Répondre maintenant
              <Icone nom="arrow-right" />
            </Link>
          </div>
          {question ? (
            <div className={styles.pile} aria-hidden="true">
              {elements.length > 2 ? <div /> : null}
              {elements.length > 1 ? <div /> : null}
              <div>
                {insecable(titreCourt(question))}
                {question.choix ? (
                  <small>
                    {question.choix.slice(0, 2).map((choix) => (
                      <span key={choix}>{choix}</span>
                    ))}
                  </small>
                ) : null}
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      {creees.length > 0 ? (
        <section aria-label="Sociétés créées">
          <ul className={styles.creees}>
            {creees.map((ligne) => (
              <li key={ligne.id}>
                <Icone nom="seal-check" />
                <div>
                  <h2>La société {nomDossier(ligne)} est créée</h2>
                  <p>Le Kbis et les statuts signés sont à télécharger.</p>
                </div>
                <Link href={`/cabinet/dossiers/${ligne.id}`} className="btn btn1">
                  Voir les documents
                  <Icone nom="arrow-right" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {aucun ? null : (
        <nav className={styles.reperes} aria-label="Vos formalités en nombres">
          {reperes.map(({ label, nombre, href, alerte }) => (
            <Link key={label} href={href} className={nombre === 0 ? styles.zero : alerte ? styles.alerte : undefined}>
              <b>{nombre}</b>
              {label}
            </Link>
          ))}
        </nav>
      )}

      <div className={styles.groupes}>
        <Groupe titre="À vous aussi" suite="vous" lignes={vous.lignes.slice(1)} total={Math.max(0, vous.total - 1)} detail={({ demandes_cabinet }) => pluriel(demandes_cabinet, "élément attendu", "éléments attendus")} />
        <Groupe titre="Légalgo s'en occupe" suite="legalgo" lignes={legalgo.lignes} total={legalgo.total} detail={({ etape }) => etape} />
        <Groupe titre="On attend votre client" suite="client" lignes={client.lignes} total={client.total} detail={(ligne) => depuis(ligne.depuis)} />
      </div>
      {aucun ? null : <div className={styles.bas}>{confier}</div>}
    </div>
  );
}
