"use client";

// Radio buttons for the activity type that submit the filter form right away.
export function TypeSwitch({ options, current }: { options: Record<string, string>; current: string }) {
  return (
    <div className="flex flex-wrap gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-0.5 sm:inline-flex">
      {Object.entries(options).map(([value, label]) => (
        <label key={value} className="cursor-pointer">
          <input
            type="radio"
            name="type"
            value={value}
            defaultChecked={current === value}
            onChange={(e) => e.currentTarget.form?.requestSubmit()}
            className="peer sr-only"
          />
          <span className="block rounded-md px-3 py-1 text-sm text-[var(--text-secondary)] peer-checked:bg-[var(--accent)] peer-checked:text-white peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-[var(--accent)]">
            {label}
          </span>
        </label>
      ))}
    </div>
  );
}
