import Link from "next/link";
import Logo from "@/components/Logo";
import Icon from "./Icon";
import Nav from "./Nav";
import ProfileMenu from "./ProfileMenu";

type Props = { userName: string; cabinetName: string; isDemo: boolean; badge: React.ReactNode; children: React.ReactNode };

export default function Shell({ userName, cabinetName, isDemo, badge, children }: Props) {
  return (
    <div className="lg">
      <div className="app-shell">
        <input type="checkbox" id="nav-toggle" className="nav-toggle-input" />
        <aside className="sidebar">
          <Link href="/cabinet" className="brand" aria-label="Légalgo, vue d'ensemble">
            <span className="logo-box">L</span>
            <div>
              <b>légal<span>go</span>.</b>
              <small>ESPACE CABINET</small>
            </div>
          </Link>
          <Link href="/cabinet/dossiers/importer" className="lg-btn primary block newcase">
            <Icon n="plus" /> Nouveau dossier
          </Link>
          <div className="workspace">
            <span className="workspace-icon">{(cabinetName || "C").trim().charAt(0).toUpperCase()}</span>
            <div>
              <b>{cabinetName || "Mon cabinet"}</b>
              <small>Espace privé</small>
            </div>
          </div>
          <div className="nav-label">ESPACE DE TRAVAIL</div>
          <Nav badge={badge} />
          {isDemo && (
            <span className="lg-pill demo" style={{ marginTop: 16, alignSelf: "start", background: "#22483e", borderColor: "#375b51", color: "#cceba9" }}>
              Démonstration · données fictives
            </span>
          )}
          <div className="side-bottom">
            <div className="side-info">
              <Icon n="shield" />
              <div>
                <b>Environnement pilote</b>
                <small>Simulations clairement signalées</small>
              </div>
            </div>
            <ProfileMenu userName={userName} cabinetName={cabinetName} />
          </div>
        </aside>
        <label htmlFor="nav-toggle" className="sidebar-backdrop" aria-hidden="true" />
        <div className="main-shell">
          <header className="topbar">
            <div className="top-left">
              <label htmlFor="nav-toggle" className="icon-btn" aria-label="Ouvrir le menu">
                <Icon n="menu" />
              </label>
              <Link href="/cabinet" aria-label="Légalgo, vue d'ensemble">
                <Logo />
              </Link>
            </div>
            <div className="top-right">
              {isDemo && <span className="lg-pill demo">Démo</span>}
              <Link href="/cabinet/dossiers/importer" className="icon-btn" aria-label="Nouveau dossier">
                <Icon n="plus" />
              </Link>
              <ProfileMenu userName={userName} cabinetName={cabinetName} compact />
            </div>
          </header>
          <main className="content">{children}</main>
        </div>
      </div>
    </div>
  );
}
