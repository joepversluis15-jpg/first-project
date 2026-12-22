// Direct zichtbaar na een klik in het menu, terwijl de pagina op de server wordt opgebouwd.
export default function Loading() {
  const block = "animate-pulse rounded-xl border border-[var(--border)] bg-[var(--surface-1)]";
  return (
    <div className="flex flex-col gap-3" aria-busy="true" aria-label="Laden">
      <div className={`${block} h-16`} />
      <div className="grid gap-3 lg:grid-cols-5">
        <div className={`${block} h-72 lg:col-span-3`} />
        <div className={`${block} h-72 lg:col-span-2`} />
      </div>
      <div className={`${block} h-96`} />
    </div>
  );
}
