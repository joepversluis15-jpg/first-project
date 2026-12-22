"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/team", label: "Team" },
  { href: "/selectie", label: "Selectie" },
  { href: "/scouting", label: "Scouting" },
  { href: "/competitie", label: "Competitie" },
];

export function Nav() {
  const path = usePathname();
  return (
    <nav className="flex rounded-full border border-[var(--border)] bg-white/5 p-1 text-sm" aria-label="Hoofdmenu">
      {LINKS.map((l) => {
        const active = path.startsWith(l.href);
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={active ? "page" : undefined}
            className={`rounded-full px-3.5 py-1 transition-colors ${active ? "bg-[var(--accent-fill)] text-white shadow-[0_0_18px_rgb(107_87_230/0.5)]" : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"}`}
          >
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}
