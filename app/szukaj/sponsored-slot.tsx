"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";

// Slot reklamowy w wynikach wyszukiwarki (kanał „web” serwera reklam w Weed-Bot).
// Zasady: zawsze oznaczony, wygląda inaczej niż oferta apteki (bez zielonej ceny),
// nigdy nie zależy od wyszukiwanej odmiany — najwyżej od miasta.
// Gdy nie ma kampanii, pokazujemy własne „miejsce na reklamę” z linkiem do cennika.
const SHOW_HOUSE_AD = true;
const MEDIA_KIT_URL = "https://api.highscanner.pl/reklama";

type SponsoredAd = {
  advertiser: string;
  category: string;
  title: string;
  body: string;
  label: string;
  targeting: "miasto" | "polska";
  click_url: string;
};

const CATEGORY_LABEL: Record<string, string> = {
  klinika: "Klinika",
  sklep: "Sklep",
  zywnosc: "Żywność",
};

type State = { status: "waiting" } | { status: "done"; ad: SponsoredAd | null };

export default function SponsoredSlot({ city }: { city: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<State>({ status: "waiting" });

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    let active = true;
    // Pytamy o reklamę dopiero, gdy slot jest na ekranie — wtedy „wyświetlenie” w raporcie
    // reklamodawcy oznacza, że ktoś naprawdę mógł ją zobaczyć.
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      fetch("/api/search", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ action: "ad", city }),
        cache: "no-store",
        signal: AbortSignal.timeout(5000),
      })
        .then((response) => (response.ok ? response.json() : null))
        .then((data: { ad?: SponsoredAd | null } | null) => { if (active) setState({ status: "done", ad: data?.ad ?? null }); })
        .catch(() => { if (active) setState({ status: "done", ad: null }); });
    }, { threshold: 0.4 });
    observer.observe(node);
    return () => { active = false; observer.disconnect(); };
  }, [city]);

  if (state.status === "done" && !state.ad && !SHOW_HOUSE_AD) return null;

  return (
    <div ref={ref} className="min-h-[9.5rem]">
      {state.status === "waiting" && (
        <div aria-hidden="true" className="h-[9.5rem] rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-700" />
      )}
      {state.status === "done" && state.ad && <AdCard ad={state.ad} />}
      {state.status === "done" && !state.ad && <HouseAd />}
    </div>
  );
}

function Label({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] font-medium uppercase tracking-[0.12em] text-zinc-600 dark:text-zinc-400">
      <span className="h-2 w-2 rounded-[2px] bg-zinc-900 dark:bg-zinc-200" aria-hidden="true" />
      {children}
    </span>
  );
}

function AdCard({ ad }: { ad: SponsoredAd }) {
  const category = CATEGORY_LABEL[ad.category];
  return (
    <aside
      aria-label={ad.label}
      className="relative rounded-2xl border border-zinc-300 bg-[#f5f3ee] p-5 dark:border-zinc-700 dark:bg-zinc-900/60 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-zinc-300/70 pb-3 dark:border-zinc-700">
        <Label>{ad.label}{category ? ` · ${category}` : ""}</Label>
        <details className="group text-xs text-zinc-600 dark:text-zinc-400 [&_summary::-webkit-details-marker]:hidden">
          <summary className="cursor-pointer list-none underline decoration-zinc-400 underline-offset-2 hover:text-zinc-900 dark:hover:text-zinc-100">
            Dlaczego to widzę?
          </summary>
          <div className="absolute inset-x-4 z-10 mt-2 rounded-xl border border-zinc-300 bg-white p-4 text-xs leading-relaxed text-zinc-700 shadow-lg dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-300 sm:inset-x-auto sm:right-5 sm:w-80">
            <p><b>Reklamodawca i płatnik:</b> {ad.advertiser}.</p>
            <p className="mt-1.5">
              {ad.targeting === "miasto"
                ? "Reklama jest kierowana na miasto wybrane w wyszukiwarce."
                : "Reklama jest pokazywana w całej Polsce."}{" "}
              Nie zależy od wyszukiwanej odmiany ani od Twojej historii. Nie mamy kont ani cookies.
            </p>
            <p className="mt-1.5">Opłata za reklamę nie zmienia kolejności ani cen ofert aptek.</p>
            <p className="mt-1.5">
              Nie przyjmujemy reklam aptek ani producentów leków.{" "}
              <a href={MEDIA_KIT_URL} target="_blank" rel="noopener" className="underline underline-offset-2">Zasady reklam</a>
            </p>
          </div>
        </details>
      </div>

      <p className="mt-4 text-xs font-medium text-zinc-500 dark:text-zinc-400">{ad.advertiser}</p>
      <h3 className="mt-1 text-lg font-semibold leading-snug tracking-tight text-zinc-950 dark:text-zinc-50">{ad.title}</h3>
      {ad.body && <p className="mt-1.5 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">{ad.body}</p>}

      <a
        href={ad.click_url}
        target="_blank"
        rel="sponsored noopener"
        className="mt-4 inline-flex items-center gap-2 rounded-lg border border-zinc-900 px-3.5 py-2 text-sm font-medium text-zinc-900 transition hover:bg-zinc-900 hover:text-white dark:border-zinc-200 dark:text-zinc-100 dark:hover:bg-zinc-100 dark:hover:text-zinc-900"
      >
        Przejdź do strony <span aria-hidden="true">↗</span>
      </a>
    </aside>
  );
}

function HouseAd() {
  return (
    <aside
      aria-label="Miejsce na reklamę"
      className="rounded-2xl border border-dashed border-zinc-300 p-5 dark:border-zinc-700 sm:p-6"
    >
      <Label>Miejsce na reklamę</Label>
      <p className="mt-3 text-base font-semibold leading-snug tracking-tight">
        Prowadzisz klinikę albo sklep z waporyzatorami?
      </p>
      <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
        To miejsce widzą pacjenci, którzy właśnie porównują ceny w swoim mieście. Reklamy są zawsze oznaczone, nie przyjmujemy aptek ani producentów leków.
      </p>
      <a href={MEDIA_KIT_URL} target="_blank" rel="noopener" className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-zinc-900 underline decoration-zinc-400 underline-offset-4 hover:decoration-zinc-900 dark:text-zinc-100">
        Zasięg i cennik <span aria-hidden="true">↗</span>
      </a>
    </aside>
  );
}
