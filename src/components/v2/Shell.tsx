import Link from "next/link";
import Logo from "@/components/Logo";
import Icon from "./Icon";
import Nav from "./Nav";
import ProfileMenu from "./ProfileMenu";

type Props = { userName: string; cabinetName: string; isDemo: boolean; badge: React.ReactNode; children: React.ReactNode };

export default function Shell({ userName, cabinetName, isDemo, badge, children }: Props) {
  return (
    <div className="lg">
      <aside className="lg-side">
        <Link href="/cabinet" aria-label="Légalgo, À traiter">
          <Logo />
        </Link>
        <Link href="/cabinet/dossiers/importer" className="lg-btn primary block">
          <Icon n="plus" /> Nouveau dossier
        </Link>
        <Nav variant="side" badge={badge} />
        {isDemo && <span className="lg-pill demo" style={{ alignSelf: "start" }}>Démonstration · données fictives</span>}
        <ProfileMenu userName={userName} cabinetName={cabinetName} />
      </aside>
      <header className="lg-top">
        <Link href="/cabinet" aria-label="Légalgo, À traiter">
          <Logo />
        </Link>
        {isDemo && <span className="lg-pill demo">Démo</span>}
        <span style={{ display: "flex", gap: 6, alignItems: "center" }}>
          <Link href="/cabinet/dossiers/importer" className="lg-btn sm" aria-label="Nouveau dossier" style={{ padding: "0 10px" }}>
            <Icon n="plus" />
          </Link>
          <ProfileMenu userName={userName} cabinetName={cabinetName} compact />
        </span>
      </header>
      <main className="lg-main">{children}</main>
      <Nav variant="bottom" badge={badge} />
    </div>
  );
}
