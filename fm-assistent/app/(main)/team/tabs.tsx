import Link from "next/link";
import { chip } from "../ui";

export function TeamTabs({ on }: { on: "elf" | "wedstrijd" | "tactiek" | "standaard" | "diepte" }) {
  return (
    <div className="seg self-start">
      <Link href="/team" aria-current={on === "elf" ? "page" : undefined} className={chip(on === "elf")}>Elf</Link>
      <Link href="/team/wedstrijd" aria-current={on === "wedstrijd" ? "page" : undefined} className={chip(on === "wedstrijd")}>Wedstrijd</Link>
      <Link href="/team/tactiek" aria-current={on === "tactiek" ? "page" : undefined} className={chip(on === "tactiek")}>Tactiekcheck</Link>
      <Link href="/team/standaard" aria-current={on === "standaard" ? "page" : undefined} className={chip(on === "standaard")}>Standaardsituaties</Link>
      <Link href="/team/diepte" aria-current={on === "diepte" ? "page" : undefined} className={chip(on === "diepte")}>Diepte</Link>
    </div>
  );
}
