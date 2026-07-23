import Link from "next/link";

/** Clean white-page shell for legal / trust docs */
export function LegalPage({
  title,
  updated,
  children,
}: {
  title: string;
  updated: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto max-w-3xl px-1 py-2 sm:py-4">
      <article className="rounded-2xl border border-zinc-200 bg-white px-5 py-8 text-zinc-900 shadow-xl shadow-black/40 sm:px-10 sm:py-12">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-zinc-500">
          Epic OS · Media Pool
        </p>
        <h1 className="mt-2 text-3xl font-black tracking-tight text-zinc-950 sm:text-4xl">
          {title}
        </h1>
        <p className="mt-2 text-sm text-zinc-500">Last updated: {updated}</p>
        <div className="prose-legal mt-8 space-y-4 text-[15px] leading-relaxed text-zinc-700">
          {children}
        </div>
        <footer className="mt-10 border-t border-zinc-200 pt-6 text-sm text-zinc-500">
          <nav className="flex flex-wrap gap-x-4 gap-y-2">
            <Link href="/privacy" className="font-medium text-zinc-800 underline">
              Privacy
            </Link>
            <Link href="/terms" className="font-medium text-zinc-800 underline">
              Terms
            </Link>
            <Link href="/aup" className="font-medium text-zinc-800 underline">
              Acceptable Use
            </Link>
            <Link href="/media" className="font-medium text-orange-700 underline">
              ← Studio
            </Link>
          </nav>
          <p className="mt-4 text-xs">
            Epic Tech AI · media-pool · Not legal advice; consult counsel for your
            jurisdiction.
          </p>
        </footer>
      </article>
    </div>
  );
}

export function LegalH2({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="!mt-8 text-lg font-bold text-zinc-950">{children}</h2>
  );
}
