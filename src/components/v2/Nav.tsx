"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import Icon from "./Icon";

const ITEMS = [
  { href: "/cabinet", label: "À traiter", icon: "inbox" },
  { href: "/cabinet/dossiers", label: "Dossiers", icon: "folder" },
  { href: "/cabinet/dossiers/importer", label: "Nouveau", icon: "plus", bottomOnly: true },
];

export default function Nav({ variant, badge }: { variant: "side" | "bottom"; badge?: React.ReactNode }) {
  const path = usePathname();
  const active = (href: string) =>
    href === "/cabinet" ? path === href : href === "/cabinet/dossiers" ? path.startsWith(href) && !path.startsWith("/cabinet/dossiers/importer") : path.startsWith(href);
  return (
    <nav className={variant === "side" ? "lg-nav" : "lg-bottom"} aria-label="Navigation principale">
      {ITEMS.filter((it) => variant === "bottom" || !it.bottomOnly).map((it) => (
        <Link key={it.href} href={it.href} aria-current={active(it.href) ? "page" : undefined}>
          <Icon n={it.icon} />
          <span>{it.label}</span>
          {it.href === "/cabinet" && badge}
        </Link>
      ))}
    </nav>
  );
}
