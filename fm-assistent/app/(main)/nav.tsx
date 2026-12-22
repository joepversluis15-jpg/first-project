"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/selectie", label: "Selectie" },
  { href: "/competitie", label: "Competitie" },
  { href: "/scouting", label: "Scouting" },
  { href: "/vergelijk", label: "Vergelijk" },
  { href: "/grafieken", label: "Grafieken" },
];

export function Nav() {
  const path = usePathname();
  return (
    <nav className="flex rounded-lg border border-[var(--border)] bg-[var(--surface-1)] p-0.5 text-sm" aria-label="Hoofdmenu">
      {LINKS.map((l) => {
        const active = path.startsWith(l.href);
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={active ? "page" : undefined}
            className={`rounded-md px-2.5 py-1 ${active ? "bg-[var(--accent)] text-white" : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"}`}
          >
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}
