import type { Metadata } from "next";
import Link from "next/link";
import { premiumMode } from "../premium/config";
import SearchExperience from "./search-experience";

export const metadata: Metadata = {
  title: "Wyszukiwarka cen i aptek",
  description:
    "Porównaj obserwowane ceny medycznej marihuany w aptekach. Sprawdź odmianę i miasto, a przed podróżą potwierdź dostępność w aptece.",
};

export default function SearchPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 border-b border-zinc-200/80 bg-white/90 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/90">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between px-4 py-3 sm:px-6">
          <Link href="/" className="font-semibold tracking-tight text-base sm:text-lg">
            HighScanner<span className="text-emerald-700 dark:text-emerald-400">.pl</span>
          </Link>
          <nav aria-label="Nawigacja główna" className="flex flex-wrap items-center gap-3 text-xs sm:text-sm [&_a]:py-1">
            <Link href="/" className="text-zinc-600 hover:text-emerald-700 dark:text-zinc-300 dark:hover:text-emerald-400">
              Strona główna
            </Link>
            <Link href="/aplikacja" className="text-zinc-600 hover:text-emerald-700 dark:text-zinc-300 dark:hover:text-emerald-400">
              Aplikacja
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-16 pt-4 sm:px-6 sm:pt-14">
        <div className="mb-4 max-w-3xl sm:mb-8">
          <p className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
            Wyszukiwarka cen · bez logowania
          </p>
          <h1 className="mt-2 text-2xl sm:mt-4 font-semibold tracking-tight sm:text-5xl">
            Znajdź obserwowane ceny <span className="text-emerald-700 dark:text-emerald-400">w aptekach</span>
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed sm:mt-4 text-zinc-600 dark:text-zinc-400 sm:text-lg">
            Wpisz odmianę, markę (np. Four 20 Pharma MAC-1) albo samo miasto. Zobacz ostatnie zapisane oferty, a dostępność potwierdź bezpośrednio w aptece.
          </p>
        </div>

        <SearchExperience premium={premiumMode() !== "off"} />
      </main>

      <footer className="border-t border-zinc-200 dark:border-zinc-800">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-6 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400 sm:px-6">
          <p>
            HighScanner nie sprzedaje leków ani nie udziela porad medycznych. Dane są obserwacjami z bazy, nie potwierdzeniem bieżącego stanu apteki. Przed podróżą skontaktuj się z apteką.
          </p>
          <div className="flex gap-4">
            <Link href="/dane" className="underline underline-offset-2 hover:text-emerald-700">Dane i źródła</Link>
            <a href="mailto:kontakt@highscanner.pl" className="underline underline-offset-2 hover:text-emerald-700">Kontakt</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
