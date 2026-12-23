"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "./ui";

const LINKS = [
  { href: "/team", label: "Team", icon: "team", also: [] },
  { href: "/selectie", label: "Selectie", icon: "selectie", also: ["/speler", "/vergelijk"] },
  { href: "/scouting", label: "Scouting", icon: "zoek", also: ["/plan"] },
  { href: "/competitie", label: "Competitie", icon: "beker", also: [] },
] as const;

export function Nav() {
  const path = usePathname();
  return (
    <nav className="flex flex-wrap gap-0.5 text-sm lg:flex-col" aria-label="Hoofdmenu">
      {LINKS.map((l) => {
        const active = [l.href, ...l.also].some((x) => path.startsWith(x));
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={active ? "page" : undefined}
            className={`flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 font-medium transition-colors ${active ? "bg-[var(--accent-fill)] text-white" : "text-[var(--text-secondary)] hover:bg-[var(--tint)] hover:text-[var(--text-primary)]"}`}
          >
            <Icon name={l.icon} />{l.label}
          </Link>
        );
      })}
    </nav>
  );
}
