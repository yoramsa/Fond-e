import Link from "@/components/ui/lien";
import { Icone } from "@/components/ui/icone";
import { Logo } from "@/components/ui/logo";
import { MiniRoute, Route } from "@/components/ui/route";
import styles from "./presentation.module.css";

function Repere({ titre, valeur, place }: { titre: string; valeur: string; place: string | undefined }) {
  return (
    <div className={`${styles.repere} ${place}`}>
      <small>{titre}</small>
      {valeur}
      <Icone nom="check-circle-fill" />
    </div>
  );
}

/** Page publique. Le document et les sociétés montrés sont des exemples, signalés comme tels. */
export function Presentation() {
  return (
    <>
      <div className={`${styles.hero} ${styles.large}`}>
        <header>
          <Logo clair />
          <nav aria-label="Principal">
            <a href="#service">Le service</a>
            <a href="#offre">L&apos;offre</a>
            <Link href="/connexion" className={`btn ${styles.connexion}`}>
              Se connecter
            </Link>
          </nav>
        </header>
        <div className={styles.accroche}>
          <h1>
            Confiez-nous vos formalités <mark>juridiques</mark>
          </h1>
          <p>
            Légalgo prend en charge les formalités des cabinets d&apos;expertise comptable. Des spécialistes, aidés par un
            moteur qui lit et contrôle chaque pièce.
          </p>
          <a href="#service" className="btn btna">
            Voir comment ça marche
            <Icone nom="arrow-down" />
          </a>
        </div>
        <div className={styles.scene} aria-hidden="true">
          <div className={styles.facture}>
            <div className={styles.fTete}>
              <b>Énergie fictive</b>
              <span>
                Service clients
                <br />
                BP 000, 69000 Lyon
              </span>
            </div>
            <div className={styles.fAdresse}>
              <span>Mme Camille Durantin</span>
              <br />
              <span>
                12 rue des Tilleuls
                <br />
                69003 Lyon
              </span>
            </div>
            <b className={styles.fTitre}>Votre facture d&apos;électricité</b>
            <p>
              Facture n° 88213
              <br />
              Émise le <span>10 décembre 2026</span>
            </p>
            <ul>
              <li>
                Abonnement du 10/11 au 10/12<i>12,40 €</i>
              </li>
              <li>
                Consommation, 212 kWh<i>31,10 €</i>
              </li>
              <li>
                Taxes et contributions<i>4,70 €</i>
              </li>
              <li>
                Total à payer<i>48,20 €</i>
              </li>
            </ul>
            <em>Exemple, document fictif</em>
          </div>
          <Repere titre="Au nom de" valeur="Camille Durantin" place={styles.r1} />
          <Repere titre="Adresse du siège" valeur="12 rue des Tilleuls" place={styles.r2} />
          <Repere titre="Moins de 3 mois" valeur="10 décembre 2026" place={styles.r3} />
        </div>
      </div>

      <main>
        <section id="service" className={`${styles.service} ${styles.large}`}>
          <h2>Vous confiez. Nous nous occupons du reste.</h2>
          <ul>
            <li>
              <h3>Votre cabinet garde la vue d&apos;ensemble</h3>
              <p>On ne vous sollicite que si votre réponse est nécessaire.</p>
              <div className={styles.vueCabinet} aria-hidden="true">
                <div>
                  Atelier Boréal <MiniRoute rang={1} />
                </div>
                <div>
                  Morin Paysages <MiniRoute rang={2} />
                </div>
                <div>
                  Maison Pellerin <MiniRoute rang={3} />
                </div>
              </div>
            </li>
            <li>
              <h3>Votre client répond sur son téléphone</h3>
              <p>Une question à la fois, sans compte.</p>
              <div className={styles.vueClient} aria-hidden="true">
                <b>Où sera installée la société ?</b>
                <span>Au domicile du président</span>
                <span>Dans un local loué</span>
              </div>
            </li>
            <li>
              <h3>Notre équipe vérifie et décide</h3>
              <p>Le moteur repère les écarts. Une personne tranche.</p>
              <div className={styles.vueEquipe} aria-hidden="true">
                <span>
                  <mark>12 rue des Tilleuls</mark>
                </span>
                <s>14 avenue Jean Jaurès</s>
              </div>
            </li>
          </ul>
        </section>

        <section className={`${styles.chemin} ${styles.large}`}>
          <h2>Sept étapes, de l&apos;ouverture à la livraison</h2>
          <Route rang={8} clair modele />
        </section>

        <section id="offre" className={`${styles.offre} ${styles.large}`}>
          <div>
            <h2>L&apos;offre prévue</h2>
            <p>
              Un abonnement, puis un prix fixe par formalité. Aujourd&apos;hui, seule la création de SASU est ouverte, et
              rien n&apos;est encore facturé.
            </p>
            <ul className={styles.disponible}>
              <li>
                <Icone nom="check-circle-fill" />
                Création de SASU<span>Disponible</span>
              </li>
              <li>
                <Icone nom="circle-dashed" />
                Dépôt des comptes annuels<span>Prévu</span>
              </li>
              <li>
                <Icone nom="circle-dashed" />
                Autres formalités<span>Prévu</span>
              </li>
            </ul>
          </div>
          <div className={styles.prix}>
            <p className={styles.montant}>
              99 € <small>HT par mois</small>
            </p>
            <p>L&apos;accès à la plateforme et un accompagnement personnalisé.</p>
            <ul>
              <li>
                <span>Dépôt des comptes annuels</span>
                <span>
                  <b>10 €</b> HT
                </span>
              </li>
              <li>
                <span>Autre formalité</span>
                <span>
                  <b>15 €</b> HT
                </span>
              </li>
            </ul>
            <p className="petit doux">Les frais externes (greffe, annonce légale) sont facturés à part.</p>
          </div>
        </section>

        <section className={`${styles.invitation} ${styles.large}`}>
          <div>
            <h2>L&apos;accès se fait sur invitation</h2>
            <p>Votre cabinet a reçu la sienne ? Ouvrez le lien qu&apos;elle contient.</p>
          </div>
          <Link href="/connexion" className="btn btn1">
            Se connecter
          </Link>
        </section>
      </main>
      <footer className={`${styles.bas} ${styles.large}`}>
        <Logo />
      </footer>
    </>
  );
}
