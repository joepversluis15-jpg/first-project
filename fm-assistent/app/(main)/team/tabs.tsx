import Link from "next/link";
import { chip } from "../ui";

export function TeamTabs({ on }: { on: "elf" | "diepte" }) {
  return (
    <div className="seg self-start">
      <Link href="/team" aria-current={on === "elf" ? "page" : undefined} className={chip(on === "elf")}>Elf</Link>
      <Link href="/team/diepte" aria-current={on === "diepte" ? "page" : undefined} className={chip(on === "diepte")}>Diepte</Link>
    </div>
  );
}
