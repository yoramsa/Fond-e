"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import Icon from "./Icon";

const ITEMS = [
  { href: "/cabinet", label: "Vue d'ensemble", icon: "grid" },
  { href: "/cabinet/dossiers", label: "Tous les dossiers", icon: "folder" },
  { href: "/cabinet/actions", label: "Mes actions", icon: "check" },
  { href: "/cabinet/processus", label: "Processus", icon: "settings" },
];

export default function Nav({ badge }: { badge?: React.ReactNode }) {
  const path = usePathname();
  const active = (href: string) => (href === "/cabinet" ? path === href : path.startsWith(href));
  return (
    <nav aria-label="Navigation principale">
      {ITEMS.map((it) => (
        <Link key={it.href} href={it.href} aria-current={active(it.href) ? "page" : undefined}>
          <Icon n={it.icon} />
          <span>{it.label}</span>
          {it.href === "/cabinet/actions" && badge}
        </Link>
      ))}
    </nav>
  );
}
