import type { Route } from "next";
import { ApercuFormalites, type FormaliteEnCours } from "@/components/cabinet/apercu";
import { enumerer } from "@/components/demande/titres";
import { adresse } from "@/components/espace/pagination";
import { ETAPES, rangEtape } from "@/components/ui/etapes";
import { Icone } from "@/components/ui/icone";
import Link from "@/components/ui/lien";
import { Panneau } from "@/components/ui/signature";
import { nomDossier } from "@/lib/adresses";
import type { CabinetContext } from "@/lib/auth/guards";
import { chargerDossier } from "@/lib/dossiers";
import { suivreElements } from "@/lib/engine/demandes";
import { formaliteLabel } from "@/lib/engine/formalites";
import { depuis, formatHeure, insecable, jourRelatif, pluriel } from "@/lib/format";
import { cabinetAJour, compterFormalites, lireFile, type LigneFile } from "@/lib/suivi";
import { situation } from "../../situation";
import styles from "./page.module.css";

/** Assez pour remplir l'écran, même avec des centaines de dossiers. Les listes complètes sont à un clic. */
const LUES = 6;
const DECISIONS = 4;
/** Les sociétés créées depuis peu sont annoncées ici ; ensuite, elles restent dans les formalités terminées. */
const MONTREES = 3;
const JOURS_ANNONCE = 30;
const recent = (iso: string) => Date.now() - Date.parse(iso) < JOURS_ANNONCE * 86_400_000;

function enCours(ligne: LigneFile): FormaliteEnCours {
  const { ton, label, motif, detail } = situation(ligne);
  return {
    id: ligne.id,
    nom: nomDossier(ligne),
    client: ligne.company_name ? ligne.client_full_name : null,
    ref: ligne.ref,
    type: formaliteLabel(ligne.formality_type),
    rang: rangEtape(ligne.formality_type, ligne.etape),
    ton: ton === "client" ? "client" : "legalgo",
    label,
    phrase: motif ?? detail,
    motif,
    responsable: ligne.responsable_nom ?? "L'équipe Légalgo",
    activite: `${jourRelatif(ligne.activite)}, ${formatHeure(ligne.activite)}`,
  };
}

/** Une seule décision : le panneau dit laquelle, sans ouvrir le dossier. */
async function lireAttendus(personne: CabinetContext, id: string): Promise<string | null> {
  const charge = await chargerDossier(personne.supabase, id, personne.cabinetId);
  if (!charge) return null;
  const elements = suivreElements(charge.dossier, charge.evaluation).filter(({ destinataire, etat }) => destinataire === "cabinet" && etat === "attendu");
  if (elements.length === 0) return null;
  return `${enumerer(elements.slice(0, 3))}${elements.length > 3 ? ` et ${pluriel(elements.length - 3, "autre", "autres")}` : ""}. `;
}

export default async function CabinetPage() {
  const personne = await cabinetAJour();
  const lire = (filtres: Partial<Parameters<typeof lireFile>[1]>) =>
    lireFile(personne, { cabinet: personne.cabinetId, page: 1, taille: LUES, compter: false, ...filtres }, "cabinet");
  const [vous, legalgo, client, termine, compte] = await Promise.all([
    lire({ aVous: true }),
    lire({ aVous: false, attendu: ["equipe", "legalgo", "organisme", "cabinet"] }),
    lire({ aVous: false, attendu: "client" }),
    lire({ aVous: false, attendu: "personne" }),
    compterFormalites(personne),
  ]);
  // La société existe dès son Kbis, à la dernière étape : le cabinet n'attend pas la remise du dossier.
  const creees = [...termine.lignes, ...legalgo.lignes.filter((ligne) => rangEtape(ligne.formality_type, ligne.etape) === ETAPES.length)]
    .filter((ligne) => recent(ligne.depuis))
    .slice(0, MONTREES);
  const seul = compte.vous === 1 ? vous.lignes[0] : undefined;
  const attendus = seul ? await lireAttendus(personne, seul.id) : null;
  const total = compte.vous + compte.legalgo + compte.client;
  const aucun = total + compte.termine === 0;
  // Le plus récent d'abord. Ce qui attend le cabinet est déjà dans le panneau : il n'est pas répété.
  const lignes = [...legalgo.lignes, ...client.lignes].sort((a, b) => b.activite.localeCompare(a.activite)).map(enCours);

  const liste = (etat: string) => adresse("/cabinet/formalites", { etat });
  const parts = [
    { cle: "vous", label: "À vous", nombre: compte.vous },
    { cle: "legalgo", label: "Chez Légalgo", nombre: compte.legalgo },
    { cle: "client", label: compte.client > 1 ? "Chez vos clients" : "Chez votre client", nombre: compte.client },
  ] as const;
  const autres: { label: string; nombre: number; href: Route; alerte?: true }[] = [
    { label: `sans réponse depuis ${pluriel(compte.delai, "jour", "jours")}`, nombre: compte.sans_reponse, href: liste("attente"), alerte: true },
    { label: compte.echeances > 1 ? "échéances sous 30 jours" : "échéance sous 30 jours", nombre: compte.echeances, href: adresse("/cabinet/societes", { tri: "echeance" }), alerte: true },
    { label: compte.termine > 1 ? "formalités terminées" : "formalité terminée", nombre: total > 0 ? compte.termine : 0, href: liste("termine") },
  ];

  const confier = (
    <Link href="/cabinet/dossiers/nouveau" className={"btn btna"}>
      <Icone nom="plus" />
      Confier une formalité
    </Link>
  );
  if (aucun) {
    return (
      <div className={styles.page}>
        <h1>Confiez votre première formalité</h1>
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
      </div>
    );
  }
  return (
    <div className={styles.page}>
      <div className={styles.tete}>
        <h1>Vue d&apos;ensemble</h1>
        {confier}
      </div>

      <div className={styles.haut}>
        {compte.vous === 0 ? (
          <Panneau calme titre={insecable(total === 0 ? "Vous n'avez rien à faire" : "Tout avance, vous n'avez rien à faire")} nom="À vous">
            <p>{total === 0 ? "Toutes vos formalités sont terminées." : "Dès que Légalgo aura besoin de votre cabinet, la demande s'affichera ici."}</p>
          </Panneau>
        ) : seul ? (
          <Panneau
            nom="À vous"
            etiquette="À vous"
            titre={
              <>
                {pluriel(seul.demandes_cabinet, "élément", "éléments")} pour {nomDossier(seul)}
              </>
            }
            gestes={
              <>
                <Link href={`/cabinet/dossiers/${seul.id}/repondre`} className="btn btna">
                  Répondre maintenant
                  <Icone nom="arrow-right" />
                </Link>
                <Link href={`/cabinet/dossiers/${seul.id}`} className="lien">
                  Voir le dossier {seul.ref}
                </Link>
              </>
            }
          >
            <p>
              {attendus}
              Le reste continue pendant ce temps.
            </p>
          </Panneau>
        ) : (
          <Panneau
            nom="À vous"
            titre={insecable(`${compte.vous} dossiers ont besoin de vous`)}
            gestes={
              compte.vous > DECISIONS ? (
                <Link href={liste("vous")} className="lien">
                  Voir les {compte.vous} dossiers
                </Link>
              ) : null
            }
          >
            <ul className={styles.decisions}>
              {vous.lignes.slice(0, DECISIONS).map((ligne) => (
                <li key={ligne.id}>
                  <Link href={`/cabinet/dossiers/${ligne.id}/repondre`}>
                    <span className={styles.qui}>
                      <b className="coupe">{nomDossier(ligne)}</b>
                      <small>{ligne.ref}</small>
                    </span>
                    <span>
                      Donner {pluriel(ligne.demandes_cabinet, "élément", "éléments")}
                      <small>{depuis(ligne.depuis)}</small>
                    </span>
                    <Icone nom="arrow-right" />
                  </Link>
                </li>
              ))}
            </ul>
          </Panneau>
        )}

        <nav className={styles.reperes} aria-label="Vos formalités en nombres">
          {total > 0 ? (
            <Link href={liste("encours")} className={styles.total}>
              <b>{total}</b>
              <span>{total > 1 ? "formalités" : "formalité"} en cours</span>
            </Link>
          ) : (
            <Link href={liste("termine")} className={styles.total}>
              <b>{compte.termine}</b>
              <span>{compte.termine > 1 ? "formalités terminées" : "formalité terminée"}</span>
            </Link>
          )}
          {total > 0 ? (
            <>
              <svg className={styles.part} viewBox={`0 0 ${total} 1`} preserveAspectRatio="none" aria-hidden="true">
                {parts.map(({ cle, nombre }, i) => (
                  <rect key={cle} className={styles[cle]} x={parts.slice(0, i).reduce((somme, part) => somme + part.nombre, 0)} width={nombre} height="1" />
                ))}
              </svg>
              <ul>
                {parts.map(({ cle, label, nombre }) =>
                  nombre > 0 ? (
                    <li key={cle}>
                      <Link href={liste(cle)}>
                        <i className={styles[cle]} />
                        {label} <b>{nombre}</b>
                      </Link>
                    </li>
                  ) : null
                )}
              </ul>
            </>
          ) : null}
          <ul className={styles.autres}>
            {autres.map(({ label, nombre, href, alerte }) =>
              nombre > 0 ? (
                <li key={label}>
                  <Link href={href} className={alerte ? styles.alerte : undefined}>
                    <span>
                      <b>{nombre}</b> {label}
                    </span>
                    <Icone nom="arrow-right" />
                  </Link>
                </li>
              ) : null
            )}
          </ul>
        </nav>
      </div>

      {creees.length > 0 ? (
        <section aria-label="Sociétés créées" className={styles.creees}>
          <ul>
            {creees.map((ligne) => (
              <li key={ligne.id}>
                <Icone nom="seal-check" />
                <div>
                  <h2>La société {nomDossier(ligne)} est créée</h2>
                  <p>
                    Formalité <span className="uni">{ligne.ref}</span> : vos documents sont à télécharger.
                  </p>
                </div>
                <Link href={`/cabinet/dossiers/${ligne.id}`} className="btn btn2 btnp">
                  Voir les documents
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {lignes.length > 0 ? <ApercuFormalites titre={compte.vous > 0 ? "Vos autres formalités" : "Formalités en cours"} lignes={lignes} totaux={{ legalgo: compte.legalgo, client: compte.client }} /> : null}
    </div>
  );
}
