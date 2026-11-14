import { LoginForm } from "./login-form";

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { fout } = await searchParams;
  return (
    <main className="flex flex-1 items-center justify-center px-4">
      <div className="w-full max-w-sm rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-6">
        <h1 className="mb-1 text-xl font-semibold">Garmin dashboard</h1>
        <p className="mb-5 text-sm text-[var(--text-secondary)]">Log in met een link per e-mail.</p>
        <LoginForm linkError={fout === "link"} />
      </div>
    </main>
  );
}
