import Link from "next/link";
import Logo from "@/components/Logo";
import SignOutButton from "@/components/auth/SignOutButton";
import NavLinks from "./NavLinks";

export default function AppShell({ cabinetName, userName, children }: { cabinetName: string; userName: string; children: React.ReactNode }) {
  return (
    <div className="app">
      <aside className="app-side">
        <Link href="/cabinet" className="app-logo" aria-label="Légalgo, accueil du cabinet">
          <Logo />
        </Link>
        <NavLinks className="side-nav" />
        <div className="side-user">
          <strong>{userName}</strong>
          <span>{cabinetName}</span>
          <SignOutButton />
        </div>
      </aside>
      <header className="app-top">
        <Link href="/cabinet" className="app-logo" aria-label="Légalgo, accueil du cabinet">
          <Logo />
        </Link>
        <SignOutButton />
      </header>
      <main className="app-main">{children}</main>
      <NavLinks className="bottom-nav" />
    </div>
  );
}
