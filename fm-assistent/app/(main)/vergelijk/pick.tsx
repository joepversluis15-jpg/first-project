"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

type Option = { value: string; label: string };

/** Keuzelijst die meteen de vergelijking ververst. */
export function Pick({ label, name, value, query, groups }: {
  label: string; name: string; value: string; query: Record<string, string>; groups: { label: string; options: Option[] }[];
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <label className="flex min-w-0 flex-col gap-1 text-xs text-[var(--text-secondary)]">
      {label}
      <select
        value={value} disabled={pending}
        onChange={(e) => { const u = new URLSearchParams({ ...query, [name]: e.target.value }); start(() => router.replace(`/vergelijk?${u}`, { scroll: false })); }}
        className="max-w-64 rounded-md border border-[var(--border)] bg-[var(--surface-1)] px-2 py-1.5 text-sm text-[var(--text-primary)]"
      >
        <option value="">Kies…</option>
        {groups.map((g) => g.options.length > 0 && (
          <optgroup key={g.label} label={g.label}>{g.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</optgroup>
        ))}
      </select>
    </label>
  );
}
