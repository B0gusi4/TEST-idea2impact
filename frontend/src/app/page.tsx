import Link from 'next/link';

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col items-center justify-center p-6 text-center">
      <span className="mb-3 rounded-full bg-blue-100 px-3 py-1 text-xs font-semibold text-blue-800">
        Idea2Impact 2026 • Fundacja Infiro
      </span>
      <h1 className="mb-3 text-3xl font-bold tracking-tight text-slate-900">
        KrokPoKroku — Diagnoza i Motywacja w Matematyce
      </h1>
      <p className="mb-8 max-w-xl text-sm text-slate-600">
        Korepetytor wybiera zadania i podejmuje decyzję na podstawie podświetlonych błędów oraz pewności ucznia (0–100%).
        Między zajęciami uczeń rozwija regularność bez kar za błędy.
      </p>
      <div className="flex flex-wrap justify-center gap-3">
        <Link
          href="/login"
          className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
        >
          Przejdź do logowania (Demo)
        </Link>
        <Link
          href="/tutor"
          className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          Panel Korepetytora
        </Link>
        <Link
          href="/student"
          className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          Panel Ucznia
        </Link>
        <Link
          href="/org"
          className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          Panel Organizacji
        </Link>
      </div>
    </main>
  );
}
