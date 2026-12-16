import Link from "next/link";
import Logo from "./Logo";

export default function Header() {
  return (
    <header className="top">
      <div className="wrap">
        <div className="nav">
          <Link className="logo" href="/" aria-label="Légalgo, accueil">
            <Logo />
          </Link>
          <Link className="btn sm" href="/cabinet/connexion">
            Se connecter
          </Link>
        </div>
      </div>
    </header>
  );
}
