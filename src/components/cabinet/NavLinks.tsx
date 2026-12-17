"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  { href: "/cabinet", label: "Accueil", icon: "M4 11l8-7 8 7v9h-5v-6H9v6H4z" },
  { href: "/cabinet/dossiers", label: "Dossiers", icon: "M3 6h7l2 2h9v11H3z" },
  { href: "/cabinet/dossiers/importer", label: "Importer", icon: "M12 16V4m0 0L7 9m5-5l5 5M4 20h16" },
];

/** Signale tout de suite que le clic est pris en compte si la page n'est pas déjà prête. */
function Pending() {
  return useLinkStatus().pending ? <i className="nav-pending" aria-hidden="true" /> : null;
}

export default function NavLinks({ className }: { className: string }) {
  const path = usePathname();
  const active = (href: string) => {
    if (href === "/cabinet") return path === href;
    if (href === "/cabinet/dossiers") return path.startsWith(href) && !path.startsWith(`${href}/importer`);
    return path.startsWith(href);
  };
  return (
    <nav className={className} aria-label="Navigation principale">
      {ITEMS.map((item) => (
        <Link key={item.href} href={item.href} prefetch aria-current={active(item.href) ? "page" : undefined}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d={item.icon} />
          </svg>
          <span>{item.label}</span>
          <Pending />
        </Link>
      ))}
    </nav>
  );
}
