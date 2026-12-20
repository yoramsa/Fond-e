"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import Icon from "./Icon";

const ITEMS = [
  { href: "/cabinet", label: "À traiter", icon: "inbox" },
  { href: "/cabinet/dossiers", label: "Dossiers", icon: "folder" },
  { href: "/cabinet/documents", label: "Documents", icon: "doc" },
];

export default function Nav({ variant, todo }: { variant: "side" | "bottom"; todo: number }) {
  const path = usePathname();
  const active = (href: string) => (href === "/cabinet" ? path === href || path.endsWith("/traiter") : href === "/cabinet/dossiers" ? path.startsWith(href) && !path.endsWith("/traiter") : path.startsWith(href));
  return (
    <nav className={variant === "side" ? "lg-nav" : "lg-bottom"} aria-label="Navigation principale">
      {ITEMS.map((it) => (
        <Link key={it.href} href={it.href} aria-current={active(it.href) ? "page" : undefined}>
          <Icon n={it.icon} />
          <span>{it.label}</span>
          {it.href === "/cabinet" && todo > 0 && (
            <span className="lg-badge" aria-label={`${todo} dossier${todo > 1 ? "s" : ""} à traiter`}>
              {todo}
            </span>
          )}
        </Link>
      ))}
    </nav>
  );
}
