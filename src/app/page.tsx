export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-portal flex-col items-center justify-center px-6 py-16">
      <div className="w-full max-w-xl rounded-card border border-navy-border bg-navy-surface p-8 shadow-card">
        <p className="text-xs font-semibold uppercase tracking-widest text-accent-purple">
          TeckTrek&apos;26
        </p>
        <h1 className="mt-2 text-2xl font-bold text-text-primary">
          Competition Results &amp; Winner Reveal Portal
        </h1>
        <p className="mt-3 text-sm text-text-secondary">
          Phase 1 repository scaffold initialized. Release engine and public portal arrive in Phases
          P2 and P3.
        </p>
      </div>
    </main>
  );
}
