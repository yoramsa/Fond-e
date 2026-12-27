import type { Route } from "next";
import Link from "@/components/ui/lien";
import { signOutAction } from "@/app/actions";
import { Avatar } from "@/components/ui/avatar";
import { Icone } from "@/components/ui/icone";
import type { Personne } from "@/lib/auth/guards";
import styles from "./compte.module.css";

/** Qui est connecté, ses autres espaces et la sortie. Une même personne peut avoir plusieurs rôles. */
export function Compte({
  personne,
  accueil,
  nom,
  vers,
  liens = [],
}: {
  personne: Personne;
  accueil: Route;
  nom: string;
  /** De quel côté le menu s'ouvre sur un grand écran. */
  vers: "haut" | "bas";
  liens?: readonly { href: Route; label: string }[];
}) {
  const espaces: { href: Route; label: string; ouvert: boolean }[] = [
    { href: "/equipe", label: "Espace Légalgo", ouvert: personne.equipe !== null },
    { href: "/cabinet", label: "Mon cabinet", ouvert: personne.cabinetId !== null },
    { href: "/console", label: "Supervision", ouvert: personne.admin },
  ];
  return (
    <details className={`${styles.compte} ${styles[vers]}`}>
      <summary aria-label={`Compte de ${nom}`}>
        <Avatar nom={nom} />
      </summary>
      <div className={styles.menu}>
        <p>
          <b>{nom}</b>
          <span className="coupe">{personne.user.email}</span>
        </p>
        {liens.map(({ href, label }) => (
          <Link key={href} href={href}>
            {label}
          </Link>
        ))}
        {espaces
          .filter(({ href, ouvert }) => ouvert && href !== accueil)
          .map(({ href, label }) => (
            <Link key={href} href={href}>
              {label}
            </Link>
          ))}
        <form action={signOutAction}>
          <button type="submit">
            <Icone nom="sign-out" />
            Se déconnecter
          </button>
        </form>
      </div>
    </details>
  );
}
