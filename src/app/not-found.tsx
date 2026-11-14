import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col justify-between bg-[var(--paper)] text-[var(--ink)]">
      <SiteHeader />

      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center px-4 py-16 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[var(--mist)]/70 text-3xl shadow-xs">
          🐾
        </div>
        <p className="mt-5 text-xs font-bold uppercase tracking-[0.2em] text-[var(--moss)]">
          შეცდომა 404
        </p>
        <h1 className="mt-2 font-[family-name:var(--font-display)] text-2xl sm:text-3xl font-bold text-[var(--ink)]">
          გვერდი ან განცხადება ვერ მოიძებნა
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-[var(--ink-soft)]">
          შესაძლოა განცხადება უკვე დასრულდა და წაიშალა, ან ბმული არასწორად არის მითითებული.
        </p>

        <div className="mt-8 flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
          <Link
            href="/"
            className="inline-flex h-12 items-center justify-center rounded-xl bg-[var(--moss)] px-6 text-sm font-semibold text-white shadow-xs transition hover:bg-[var(--leaf)]"
          >
            რუკაზე დაბრუნება
          </Link>
          <Link
            href="/dzieba"
            className="inline-flex h-12 items-center justify-center rounded-xl border border-[var(--mist)] bg-white px-6 text-sm font-semibold text-[var(--ink)] transition hover:bg-[var(--paper)]"
          >
            განცხადებების ძებნა
          </Link>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
