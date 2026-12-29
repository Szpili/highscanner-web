"use client";

import { FormEvent, KeyboardEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import OffersMap, { type MapOffer } from "./offers-map";
import PriceHistory from "./price-history";

// ponytail: brak endpointu na zgłoszenia od użytkowników — formularz tylko udawał zapis. Włącz po podpięciu backendu.
const REPORTS_ENABLED = false;

type Strain = {
  strain: string;
  pharmacies: number;
  min_per_g: number | null;
  limited: boolean;
};

type CatalogItem = {
  strain: string;
  product: string;
  pharmacies: number;
  min_per_g: number | null;
  limited: boolean;
};

type Freshness = {
  status?: string;
  age_hours?: number | null;
  newest_scraped_at?: string | null;
};

type Offer = {
  pharmacy: string;
  address: string | null;
  phone: string | null;
  price_per_g: number | null;
  stock_only: boolean;
  limited: boolean;
  suspect: boolean;
  availability: string | null;
  hours: string | null;
  product: string | null;
  seen_at: string | null;
  lat?: number | null;
  lng?: number | null;
};

const POPULAR_CITIES = [
  "Warszawa", "Kraków", "Łódź", "Wrocław", "Poznań", "Gdańsk", "Szczecin", "Bydgoszcz",
  "Lublin", "Katowice", "Białystok", "Gdynia", "Częstochowa", "Radom", "Toruń", "Kielce",
  "Gliwice", "Olsztyn", "Rzeszów", "Opole", "Koszalin", "Tarnów", "Płock", "Elbląg",
];

async function postSearch<T>(body: Record<string, string | boolean | string[] | { product: string; strain: string }[]>, timeoutMs = 9000): Promise<T> {
  // Jedna cicha ponowna próba: restart backendu albo chwilowy zator zwykle mija po sekundzie.
  const send = () => fetch("/api/search", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(timeoutMs),
  }).catch((error: unknown) => {
    throw new Error(error instanceof DOMException && error.name === "TimeoutError"
      ? "Serwer odpowiada zbyt wolno. Spróbuj ponownie za chwilę."
      : "Brak połączenia z serwerem. Spróbuj ponownie za chwilę.");
  });
  let response = await send();
  if (response.status >= 500) {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    response = await send();
  }

  const data = (await response.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!response.ok || !data) throw new Error(data?.error || "Nie udało się pobrać danych.");
  return data;
}

function price(value: number | null | undefined) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "—";
  return value.toLocaleString("pl-PL", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function freshnessLabel(freshness: Freshness | null) {
  if (typeof freshness?.age_hours !== "number") return null;
  const hours = Math.max(0, Math.round(freshness.age_hours));
  if (hours < 1) return "mniej niż godzinę temu";
  if (hours < 24) return `około ${hours} godz. temu`;
  const days = Math.round(hours / 24);
  return `około ${days} dni temu`;
}

const PASSIVE_KEYS = new Set(["Shift", "Control", "Alt", "AltGraph", "Meta", "CapsLock", "Enter"]);

export default function SearchExperience({premium}: {premium:boolean}) {
  const [strains, setStrains] = useState<Strain[]>([]);
  const [freshness, setFreshness] = useState<Freshness | null>(null);
  const [strainQuery, setStrainQuery] = useState("");
  const [city, setCity] = useState("");
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [activeSuggestion, setActiveSuggestion] = useState(-1);
  const [offers, setOffers] = useState<Offer[] | null>(null);
  const [budcareLink, setBudcareLink] = useState<string | null>(null);
  const [searchedFor, setSearchedFor] = useState<{ strain: string; city: string; product?: string; productStrain?: string } | null>(null);
  // Katalog: wynik „marka + odmiana" albo samego miasta (pary odmiana × produkt) — klik = oferty produktu.
  const [catalogItems, setCatalogItems] = useState<CatalogItem[] | null>(null);
  const [catalogFor, setCatalogFor] = useState<{ q: string; city: string } | null>(null);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [loading, setLoading] = useState(false);
  const [catalogError, setCatalogError] = useState("");
  const [searchError, setSearchError] = useState("");
  const [refreshStatus, setRefreshStatus] = useState("");
  const [refreshingResults, setRefreshingResults] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportingOffer, setReportingOffer] = useState<Offer | null>(null);
  const [reportSaved, setReportSaved] = useState(false);
  const resultsRef = useRef<HTMLElement>(null);
  const searchOrigin = useRef<Element | null>(null);

  useEffect(() => {
    if (loading || !searchOrigin.current) return;
    const origin = searchOrigin.current;
    searchOrigin.current = null;
    if (searchError || document.activeElement !== origin) return;
    resultsRef.current?.focus({ preventScroll: true });
    resultsRef.current?.scrollIntoView({ block: "start" });
  }, [loading, searchError, offers, catalogItems]);

  const inputRef = useRef<HTMLInputElement>(null);
  // Lista / Mapa (issue #2). Lista domyślna; na mapie lista niżej = apteki z widocznego obszaru.
  const [view, setView] = useState<"list" | "map">("list");
  // Wyszukiwanie w adresie strony (?q=&miasto=&produkt=&odmiana=&widok=mapa): da się dodać do zakładek
  // i wysłać link. replaceState, bez przeładowania i bez wpisów w historii przy każdym kliknięciu.
  const urlRef = useRef<{ q: string; miasto: string; produkt?: string; odmiana?: string }>({ q: "", miasto: "" });
  const writeUrl = useCallback((mode: "list" | "map") => {
    const params = new URLSearchParams();
    const state = urlRef.current;
    if (state.q) params.set("q", state.q);
    if (state.miasto) params.set("miasto", state.miasto);
    if (state.produkt) params.set("produkt", state.produkt);
    if (state.odmiana) params.set("odmiana", state.odmiana);
    if (mode === "map") params.set("widok", "mapa");
    const qs = params.toString();
    window.history.replaceState(window.history.state, "", qs ? `${window.location.pathname}?${qs}` : window.location.pathname);
  }, []);
  const viewRef = useRef<"list" | "map">("list");
  // Numer bieżącego wyszukiwania: spóźniona odpowiedź starszego zapytania nie nadpisze nowszych wyników.
  const requestId = useRef(0);
  const pendingUrlSearch = useRef<{ q: string; miasto: string; open?: { produkt: string; odmiana?: string } } | null>(null);
  function changeView(mode: "list" | "map") {
    // Mapa listy produktów, która się nie wczytała, spróbuje ponownie po powrocie na Mapę.
    if (catalogMap?.error) setCatalogMap(null);
    viewRef.current = mode;
    setView(mode);
    writeUrl(mode);
  }
  const [visibleOnMap, setVisibleOnMap] = useState<MapOffer[] | null>(null);
  const onVisibleChange = useCallback((visible: MapOffer[] | null) => setVisibleOnMap(visible), []);
  // Mapa dla listy produktów (wyszukiwanie marki albo samego miasta).
  const catalogMapRequested = useRef("");
  const [catalogMap, setCatalogMap] = useState<{ key: string; offers: Offer[] | null; products: number; error: string } | null>(null);

  useEffect(() => {
    let active = true;
    postSearch<{ strains: Strain[]; freshness: Freshness | null }>({ action: "bootstrap" })
      .then((data) => {
        if (!active) return;
        setStrains(data.strains);
        setFreshness(data.freshness);
        const params = new URLSearchParams(window.location.search);
        const clip = (key: string, max = 100) => (params.get(key) ?? "").trim().slice(0, max);
        const q = clip("q");
        const miasto = clip("miasto");
        if (params.get("widok") === "mapa") { viewRef.current = "map"; setView("map"); }
        if (q || miasto) {
          setStrainQuery(q);
          setCity(miasto);
          const produkt = clip("produkt", 160);
          pendingUrlSearch.current = { q, miasto, open: produkt ? { produkt, odmiana: clip("odmiana") || undefined } : undefined };
        }
      })
      .catch((error: unknown) => {
        if (!active) return;
        setCatalogError(error instanceof Error ? error.message : "Nie udało się pobrać katalogu odmian.");
      })
      .finally(() => {
        if (active) setLoadingCatalog(false);
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!suggestionsOpen || activeSuggestion < 0) return;
    document.getElementById(`strain-option-${activeSuggestion}`)?.scrollIntoView({ block: "nearest" });
  }, [activeSuggestion, suggestionsOpen]);

  const matches = useMemo(() => {
    const query = strainQuery.trim().toLocaleLowerCase("pl-PL");
    const filtered = query
      ? strains.filter((item) => item.strain.toLocaleLowerCase("pl-PL").includes(query))
      : strains;
    return filtered.slice(0, 7);
  }, [strainQuery, strains]);

  const chosenStrain = () => {
    const query = strainQuery.trim().toLocaleLowerCase("pl-PL");
    return strains.find((item) => item.strain.toLocaleLowerCase("pl-PL") === query)?.strain ?? "";
  };

  function chooseStrain(value: string) {
    searchOrigin.current = null;
    setStrainQuery(value);
    setSuggestionsOpen(false);
    setActiveSuggestion(-1);
  }

  function chooseCity(value: string) {
    searchOrigin.current = null;
    setCity(value);
  }

  function onStrainKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    // Sam modyfikator albo ponowny Enter w trakcie ładowania to nie edycja: fokus nadal ma przejść do wyników.
    if (!PASSIVE_KEYS.has(event.key)) searchOrigin.current = null;
    if (event.key === "ArrowDown" && matches.length) {
      event.preventDefault();
      setSuggestionsOpen(true);
      setActiveSuggestion((index) => index < 0 ? 0 : (index + 1) % matches.length);
    } else if (event.key === "ArrowUp" && matches.length) {
      event.preventDefault();
      setSuggestionsOpen(true);
      setActiveSuggestion((index) => index <= 0 ? matches.length - 1 : index - 1);
    } else if (event.key === "Enter" && suggestionsOpen && activeSuggestion >= 0 && matches[activeSuggestion]) {
      event.preventDefault();
      chooseStrain(matches[activeSuggestion].strain);
    } else if (event.key === "Escape") {
      setSuggestionsOpen(false);
    }
  }

  async function openProduct(item: CatalogItem, searchCity: string) {
    const id = ++requestId.current;
    setLoading(true);
    setSearchError("");
    setRefreshStatus("");
    setOffers(null);
    setBudcareLink(null);
    setSearchedFor({ strain: item.strain ? `${item.strain} · ${item.product}` : item.product, city: searchCity, product: item.product, productStrain: item.strain });
    urlRef.current = { ...urlRef.current, produkt: item.product, odmiana: item.strain || undefined };
    writeUrl(viewRef.current);
    try {
      const data = await postSearch<{ results: Offer[]; budcare_url?: string | null }>({ action: "results", product: item.product, ...(item.strain ? { strain: item.strain } : {}), city: searchCity });
      if (id !== requestId.current) return;
      setOffers(data.results);
      setBudcareLink(data.budcare_url ?? null);
    } catch (error) {
      if (id !== requestId.current) return;
      setSearchError(error instanceof Error ? error.message : "Chwilowo nie można pobrać ofert.");
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }

  async function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    setSuggestionsOpen(false);
    const q = strainQuery.trim();
    const searchCity = city.trim();
    if (!chosenStrain() && !q && !searchCity) {
      setSearchError("Wpisz odmianę, markę albo miasto.");
      inputRef.current?.focus();
      return;
    }
    searchOrigin.current = document.activeElement;
    await runSearch(q, searchCity, strains);
  }

  async function runSearch(q: string, searchCity: string, strainList: Strain[], open?: { produkt: string; odmiana?: string }) {
    const lower = q.toLocaleLowerCase("pl-PL");
    const strain = strainList.find((item) => item.strain.toLocaleLowerCase("pl-PL") === lower)?.strain ?? "";
    const id = ++requestId.current;
    urlRef.current = { q, miasto: searchCity };
    writeUrl(viewRef.current);
    if (!strain) {
      // Marka, produkt, kawałek nazwy albo samo miasto → katalog par odmiana × produkt.
      setLoading(true);
      setSearchError("");
      setRefreshStatus("");
      setOffers(null);
      setSearchedFor(null);
      setCatalogItems(null);
      setCatalogFor({ q, city: searchCity });
      try {
        const data = await postSearch<{ items: CatalogItem[] }>({ action: "catalog", q, city: searchCity });
        if (id !== requestId.current) return;
        setCatalogItems(data.items);
        setLoading(false);
        const fromUrl = open ? data.items.find((item) => item.product === open.produkt && (!open.odmiana || item.strain === open.odmiana)) : undefined;
        if (fromUrl) void openProduct(fromUrl, searchCity);
        else if (data.items.length === 1) void openProduct(data.items[0], searchCity);
      } catch (error) {
        if (id !== requestId.current) return;
        setSearchError(error instanceof Error ? error.message : "Chwilowo nie można pobrać katalogu.");
        setLoading(false);
      }
      return;
    }
    setCatalogItems(null);
    setCatalogFor(null);

    setLoading(true);
    setSearchError("");
    setRefreshStatus("");
    setOffers(null);
    setBudcareLink(null);
    setSearchedFor({ strain, city: searchCity });
    try {
      const data = await postSearch<{ results: Offer[]; budcare_url?: string | null }>({ action: "results", strain, city: searchCity });
      if (id !== requestId.current) return;
      setOffers(data.results);
      setBudcareLink(data.budcare_url ?? null);
      if (searchCity) {
        setRefreshStatus("requesting");
        void postSearch<{ status: string }>({ action: "request_refresh", strain, city: searchCity })
          .then((result) => { if (id === requestId.current) setRefreshStatus(result.status); })
          .catch(() => { if (id === requestId.current) setRefreshStatus("unavailable"); });
      } else {
        setRefreshStatus("city_required");
      }
    } catch (error) {
      if (id !== requestId.current) return;
      setSearchError(error instanceof Error ? error.message : "Chwilowo nie można pobrać ofert.");
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }

  // Wyszukiwanie z adresu strony, gdy katalog odmian już jest (ustawiane w bootstrapie).
  useEffect(() => {
    const pending = pendingUrlSearch.current;
    if (!pending || !strains.length) return;
    pendingUrlSearch.current = null;
    void runSearch(pending.q, pending.miasto, strains, pending.open);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [strains]);

  async function checkForNewerResults() {
    if (!searchedFor || refreshingResults) return;
    const id = requestId.current;
    setRefreshingResults(true);
    try {
      const data = await postSearch<{ results: Offer[]; budcare_url?: string | null }>({
        action: "results",
        ...(searchedFor.product ? { product: searchedFor.product, ...(searchedFor.productStrain ? { strain: searchedFor.productStrain } : {}) } : { strain: searchedFor.strain }),
        city: searchedFor.city,
        fresh: true,
      });
      if (id !== requestId.current) return;
      setOffers(data.results);
      setBudcareLink((prev) => data.budcare_url ?? prev);
    } catch (error) {
      if (id === requestId.current) setSearchError(error instanceof Error ? error.message : "Nie udało się odświeżyć wyników.");
    } finally {
      setRefreshingResults(false);
    }
  }

  function submitPriceReport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // This is a UI prototype; the current API has no user-submission endpoint.
    setReportOpen(false);
    setReportSaved(true);
  }

  const freshnessAge = freshnessLabel(freshness);
  const freshnessIsHealthy = freshness?.status === "ok";
  // useMemo: ta sama tablica między renderami, inaczej mapa budowałaby się od nowa przy każdym renderze.
  const displayedOffers = useMemo(() => offers?.slice().sort((a, b) => {
    const aPrice = typeof a.price_per_g === "number" && Number.isFinite(a.price_per_g) ? a.price_per_g : null;
    const bPrice = typeof b.price_per_g === "number" && Number.isFinite(b.price_per_g) ? b.price_per_g : null;
    if (aPrice === null) return bPrice === null ? 0 : 1;
    if (bPrice === null) return -1;
    return aPrice - bPrice;
  }) ?? null, [offers]);
  const catalogKey = catalogItems && catalogFor ? `${catalogFor.q}|${catalogFor.city}|${catalogItems.length}` : "";
  useEffect(() => {
    if (view !== "map" || loading || !catalogItems?.length || !catalogFor || offers !== null) return;
    if (catalogMap?.key === catalogKey || catalogMapRequested.current === catalogKey) return;
    const key = catalogKey;
    catalogMapRequested.current = key;
    postSearch<{ results: Offer[]; products: number }>({ action: "catalog_map", products: catalogItems.map((item) => ({ product: item.product, strain: item.strain })), city: catalogFor.city }, 15000)
      .then((data) => { if (catalogMapRequested.current === key) setCatalogMap({ key, offers: data.results, products: data.products, error: "" }); })
      .catch((error: unknown) => {
        if (catalogMapRequested.current !== key) return;
        catalogMapRequested.current = ""; // pozwól spróbować ponownie po przełączeniu widoku
        setCatalogMap({ key, offers: null, products: 0, error: error instanceof Error ? error.message : "Nie udało się pobrać mapy." });
      });
  }, [view, loading, catalogKey, catalogItems, catalogFor, offers, catalogMap?.key]);
  const currentCatalogMap = catalogMap?.key === catalogKey ? catalogMap : null;
  const rawCatalogMapOffers = catalogMap?.offers ?? null;
  const catalogMapOffers = useMemo(() => rawCatalogMapOffers?.slice().sort((a, b) => (a.price_per_g ?? 1e9) - (b.price_per_g ?? 1e9)) ?? null, [rawCatalogMapOffers]);
  const shownCatalogMapOffers = currentCatalogMap ? catalogMapOffers : null;
  const catalogVisible = view === "map" && visibleOnMap && shownCatalogMapOffers ? shownCatalogMapOffers.filter((offer) => visibleOnMap.includes(offer)) : null;

  const visibleSet = view === "map" && visibleOnMap ? new Set<MapOffer>(visibleOnMap) : null;
  const listedOffers = visibleSet ? displayedOffers?.filter((offer) => visibleSet.has(offer)) ?? null : displayedOffers;

  const viewToggle = (
    <div className="mb-4 inline-flex rounded-xl border border-zinc-300 p-1 dark:border-zinc-700" role="group" aria-label="Widok wyników">
      {(["list", "map"] as const).map((mode) => (
        <button key={mode} type="button" aria-pressed={view === mode} onClick={() => changeView(mode)} className={`min-h-11 rounded-lg px-4 py-1.5 text-sm font-medium transition ${view === mode ? "bg-emerald-700 text-white" : "text-zinc-600 hover:text-emerald-800 dark:text-zinc-300 dark:hover:text-emerald-300"}`}>
          {mode === "list" ? "Lista" : "Mapa"}
        </button>
      ))}
    </div>
  );

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
      <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-7" aria-labelledby="search-heading">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="search-heading" className="text-xl font-semibold tracking-tight sm:text-2xl">Ustaw wyszukiwanie</h2>
          </div>
          <span className="hidden rounded-xl bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200 sm:inline-flex">{strains.length || "…"} odmian</span>
        </div>

        <form className="mt-4 space-y-4 sm:mt-6 sm:space-y-5" onChange={() => { searchOrigin.current = null; }} onSubmit={submitSearch}>
          <div className="relative">
            <label htmlFor="strain" className="mb-2 block text-sm font-medium">Odmiana, marka albo produkt <span className="font-normal text-zinc-500 dark:text-zinc-400">(opcjonalnie przy mieście)</span></label>
            <input
              ref={inputRef}
              id="strain"
              type="text"
              role="combobox"
              aria-autocomplete="list"
              aria-expanded={suggestionsOpen && matches.length > 0}
              aria-controls={suggestionsOpen && matches.length ? "strain-options" : undefined}
              aria-activedescendant={suggestionsOpen && activeSuggestion >= 0 && matches[activeSuggestion] ? `strain-option-${activeSuggestion}` : undefined}
              autoComplete="off"
              value={strainQuery}
              onFocus={() => setSuggestionsOpen(true)}
              onBlur={() => window.setTimeout(() => setSuggestionsOpen(false), 120)}
              onChange={(event) => { setStrainQuery(event.target.value); setSuggestionsOpen(true); setActiveSuggestion(-1); setSearchError(""); }}
              onKeyDown={onStrainKeyDown}
              placeholder={loadingCatalog ? "Ładowanie katalogu…" : "np. MAC 1, Tilray 18"}
              disabled={loadingCatalog || Boolean(catalogError)}
              className="w-full rounded-xl border border-zinc-500 bg-white px-4 py-3.5 text-base placeholder:text-zinc-600 dark:placeholder:text-zinc-400 outline-none transition focus:border-emerald-600 focus:ring-4 focus:ring-emerald-600/10 disabled:opacity-60 dark:border-zinc-400 dark:bg-zinc-950"
            />
            {suggestionsOpen && matches.length > 0 && (
              <div id="strain-options" role="listbox" className="absolute z-20 mt-2 max-h-72 w-full overflow-auto rounded-xl border border-zinc-200 bg-white p-1 shadow-xl dark:border-zinc-700 dark:bg-zinc-900">
                {matches.map((item, index) => (
                  <button
                    key={item.strain}
                    id={`strain-option-${index}`}
                    type="button"
                    role="option"
                    aria-selected={index === activeSuggestion}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => chooseStrain(item.strain)}
                    className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left text-sm ${index === activeSuggestion ? "bg-emerald-50 dark:bg-emerald-950/70" : "hover:bg-zinc-50 dark:hover:bg-zinc-800"}`}
                  >
                    <span className="font-medium">{item.strain}</span>
                    <span className="shrink-0 text-xs text-zinc-500 dark:text-zinc-400">
                      {item.min_per_g !== null ? `od ${price(item.min_per_g)} zł/g` : `${item.pharmacies} aptek`}
                    </span>
                  </button>
                ))}
              </div>
            )}
            {loadingCatalog && <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">Pobieram katalog odmian…</p>}
            {catalogError && <p role="alert" className="mt-2 text-sm text-rose-700 dark:text-rose-300">{catalogError}</p>}
          </div>

          <div>
            <div className="mb-2 flex items-baseline justify-between gap-3">
              <label htmlFor="city" className="block text-sm font-medium">Miasto <span className="font-normal text-zinc-500 dark:text-zinc-400">(opcjonalnie)</span></label>
              {city && <button type="button" onClick={() => chooseCity("")} className="text-xs font-medium text-emerald-700 underline underline-offset-2 hover:text-emerald-800 dark:text-emerald-400">Wyczyść · cała Polska</button>}
            </div>
            <input
              id="city"
              type="text"
              list="popular-cities"
              value={city}
              onChange={(event) => setCity(event.target.value)}
              placeholder="np. Warszawa"
              autoComplete="address-level2"
              className="w-full rounded-xl border border-zinc-500 bg-white px-4 py-3.5 text-base placeholder:text-zinc-600 dark:placeholder:text-zinc-400 outline-none transition focus:border-emerald-600 focus:ring-4 focus:ring-emerald-600/10 dark:border-zinc-400 dark:bg-zinc-950"
            />
            <datalist id="popular-cities">
              {POPULAR_CITIES.map((name) => <option key={name} value={name} />)}
            </datalist>
            <div className="mt-3 flex flex-wrap gap-2" aria-label="Popularne miasta">
              {["Warszawa", "Kraków", "Wrocław", "Gdańsk", "Poznań"].map((name) => (
                <button key={name} type="button" aria-pressed={city === name} onClick={() => chooseCity(name)} className={`min-h-9 rounded-full border px-3 py-1.5 text-xs transition ${city === name ? "border-emerald-600 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200" : "border-zinc-200 text-zinc-600 hover:border-emerald-400 dark:border-zinc-700 dark:text-zinc-300"}`}>
                  {name}
                </button>
              ))}
            </div>
            <p className="mt-2 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">Możesz wpisać inne miasto. Samo miasto (bez odmiany) pokaże wszystko, co tam obserwujemy. Bez miasta — cała Polska.</p>
          </div>

          {searchError && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2.5 text-sm text-rose-800 dark:bg-rose-950/40 dark:text-rose-200">{searchError}</p>}

          <button
            type="submit"
            disabled={loadingCatalog || Boolean(catalogError)}
            aria-disabled={loading || loadingCatalog || Boolean(catalogError)}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 py-3.5 text-base font-semibold text-white shadow-sm transition hover:bg-emerald-800 focus:outline-none focus:ring-4 focus:ring-emerald-600/25 aria-disabled:cursor-wait aria-disabled:opacity-70"
          >
            {loading ? <><span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden="true" /> Szukam ofert…</> : <>Pokaż obserwowane oferty <span aria-hidden="true">→</span></>}
          </button>
        </form>

        <p className="mt-5 flex gap-2 border-t border-zinc-100 pt-4 text-xs leading-relaxed text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
          <span className="mt-0.5 shrink-0 text-emerald-700 dark:text-emerald-400" aria-hidden="true">ⓘ</span>
          Wybrana odmiana i miasto trafiają do serwera, aby pobrać oferty. Przy wyszukiwaniu z miastem możemy też zlecić odświeżenie cen — może to chwilę potrwać. Bez kont użytkowników. Lokalizację (przycisk „Moja okolica” na mapie) sprawdza tylko Twoja przeglądarka i nie wysyłamy jej na nasz serwer.
        </p>
      </section>

      <section ref={resultsRef} tabIndex={-1} aria-label="Wyniki wyszukiwania" aria-live="polite" aria-busy={loading} className="min-w-0">
        <div className={`mb-4 rounded-xl border px-4 py-3 text-sm leading-relaxed ${freshnessIsHealthy ? "border-emerald-200 bg-emerald-50/70 text-emerald-950 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100" : "border-amber-200 bg-amber-50 text-amber-950 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-100"}`}>
          <p className="font-semibold">{freshnessIsHealthy ? "Zbieranie danych działa" : freshness ? "Dane mogą być opóźnione" : "Sprawdź datę obserwacji"}</p>
          <p className="mt-1 text-xs opacity-85">
            {freshnessAge
              ? `Ostatni nowy zapis w całej bazie: ${freshnessAge}. To nie potwierdza świeżości każdej oferty.`
              : "Wyniki pokazują obserwacje z bazy, nie bieżący stan apteki."}
          </p>
        </div>

        {loading && (
          <div className="space-y-3" aria-label="Ładowanie wyników">
            {[0, 1, 2].map((item) => <div key={item} className="h-32 animate-pulse rounded-2xl border border-zinc-200 bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900" />)}
          </div>
        )}

        {!loading && offers === null && catalogItems !== null && catalogFor && (
          <div>
            <div className="mb-4">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-zinc-500 dark:text-zinc-400">Produkty dla</p>
              <h2 className="mt-1 text-xl font-semibold tracking-tight">{catalogFor.q || "Wszystko"}</h2>
              <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{catalogFor.city || "Cała Polska"} · {catalogItems.length} {catalogItems.length === 1 ? "produkt" : "pozycji"} · najtaniej najpierw</p>
            </div>
            {catalogItems.length === 0 ? (
              <div className="rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
                <h3 className="font-semibold">Nic nie pasuje</h3>
                <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">Spróbuj krótszej frazy (np. sama marka albo sama odmiana) albo usuń miasto.</p>
              </div>
            ) : (
              <>
              {viewToggle}
              {view === "map" ? (
                <div>
                  {currentCatalogMap?.error ? (
                    <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2.5 text-sm text-rose-800 dark:bg-rose-950/40 dark:text-rose-200">{currentCatalogMap.error}</p>
                  ) : !shownCatalogMapOffers ? (
                    <div className="h-[420px] animate-pulse rounded-2xl border border-zinc-200 bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900" aria-label="Ładuję mapę" />
                  ) : (
                    <>
                      <OffersMap offers={shownCatalogMapOffers} onVisibleChange={onVisibleChange} />
                      <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
                        Pinezka = najtańszy z {currentCatalogMap?.products ?? 0} {new Set(catalogItems.map((c) => c.product)).size > (currentCatalogMap?.products ?? 0) ? "najtańszych produktów z listy" : "produktów z listy"} w tej aptece. Kliknij aptekę na liście niżej, żeby zobaczyć wszystkie oferty tego produktu.
                      </p>
                      {catalogVisible && <p className="mt-3 text-sm font-medium">W widocznym obszarze: {catalogVisible.length} {catalogVisible.length === 1 ? "apteka" : [2, 3, 4].includes(catalogVisible.length % 10) && ![12, 13, 14].includes(catalogVisible.length % 100) ? "apteki" : "aptek"}</p>}
                      <ul className="mt-3 space-y-2">
                        {catalogVisible?.map((offer, index) => {
                          const item = catalogItems.find((c) => c.product === offer.product);
                          return (
                            <li key={`${offer.pharmacy}-${offer.address}-${index}`}>
                              <div className="flex items-center justify-between gap-4 rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
                                <button type="button" onClick={() => item && openProduct(item, catalogFor.city)} className="min-w-0 text-left">
                                  <span className="block text-base font-semibold">{offer.pharmacy || "Apteka"}</span>
                                  {offer.address && <span className="block text-sm text-zinc-600 dark:text-zinc-400">{offer.address}</span>}
                                  <span className="mt-1 block text-xs text-zinc-500 dark:text-zinc-400">{offer.product}{offer.availability ? ` · ${offer.availability}` : ""}</span>
                                </button>
                                <span className="flex shrink-0 flex-col items-end gap-2">
                                  <span className="text-lg font-semibold text-emerald-800 dark:text-emerald-300">{typeof offer.price_per_g === "number" ? `${price(offer.price_per_g)} zł` : "—"}</span>
                                  {offer.phone && <a href={`tel:${offer.phone.replace(/[^\d+]/g, "")}`} className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-medium hover:border-emerald-600 dark:border-zinc-700">Zadzwoń</a>}
                                </span>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    </>
                  )}
                </div>
              ) : (
              <ul className="space-y-2">
                {catalogItems.map((item) => (
                  <li key={`${item.strain}|${item.product}`}>
                    <button type="button" onClick={() => openProduct(item, catalogFor.city)} className="flex w-full items-center justify-between gap-4 rounded-2xl border border-zinc-200 bg-white p-4 text-left transition hover:border-emerald-500 dark:border-zinc-800 dark:bg-zinc-900">
                      <span className="min-w-0">
                        {item.strain && <span className="block text-base font-semibold">{item.strain}</span>}
                        <span className={item.strain ? "block text-sm text-zinc-600 dark:text-zinc-400" : "block text-base font-semibold"}>{item.product}</span>
                        <span className="mt-1 block text-xs text-zinc-500 dark:text-zinc-400">{item.pharmacies} {item.pharmacies === 1 ? "apteka" : "aptek"}{item.limited ? " · tylko ostatnie sztuki" : ""}</span>
                      </span>
                      <span className="shrink-0 text-right">
                        <span className="block text-lg font-semibold text-emerald-800 dark:text-emerald-300">{item.min_per_g !== null ? `od ${price(item.min_per_g)} zł` : "—"}</span>
                        <span className="block text-xs text-zinc-500 dark:text-zinc-400">za gram</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              )}
              </>
            )}
          </div>
        )}

        {!loading && offers === null && catalogItems === null && (
          <div className="flex min-h-64 flex-col justify-center rounded-2xl border border-dashed border-zinc-300 bg-zinc-50/70 p-7 dark:border-zinc-700 dark:bg-zinc-900/40 sm:p-9">
            <span className="text-xs font-semibold uppercase tracking-[0.14em] text-zinc-500 dark:text-zinc-400">Wyniki wyszukiwania</span>
            <h2 className="mt-3 text-2xl font-semibold tracking-tight">Wpisz odmianę, markę albo samo miasto</h2>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">Wpisy mogą być nieaktualne — przed wyjazdem zadzwoń do apteki.</p>
          </div>
        )}

        {!loading && offers !== null && searchedFor && (
          <div>
            {premium && searchedFor.city && (searchedFor.product ? searchedFor.productStrain : searchedFor.strain) && <a className="mb-5 flex flex-wrap justify-between gap-2 rounded-xl border border-emerald-700 p-4 text-emerald-800 dark:text-emerald-300" href={"/premium#"+new URLSearchParams({strain:searchedFor.productStrain || searchedFor.strain, city:searchedFor.city})}><span>Premium · Do 5 aptek</span><strong>Sprawdź telefonicznie →</strong></a>}
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
              <div>
                {catalogItems !== null && catalogItems.length > 1 && <button type="button" onClick={() => { requestId.current++; setOffers(null); setSearchedFor(null); setRefreshingResults(false); urlRef.current = { q: urlRef.current.q, miasto: urlRef.current.miasto }; writeUrl(viewRef.current); }} className="mb-2 text-xs font-medium text-emerald-700 underline underline-offset-2 dark:text-emerald-400">← wróć do listy produktów</button>}
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-zinc-500 dark:text-zinc-400">Wyniki dla</p>
                <h2 className="mt-1 text-xl font-semibold tracking-tight">{searchedFor.strain}</h2>
                <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{searchedFor.city || "Cała Polska"}</p>
                {budcareLink && (
                  <a href={budcareLink} target="_blank" rel="noopener sponsored" className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-emerald-700 underline underline-offset-2 hover:text-emerald-800 dark:text-emerald-400">
                    <span className="rounded bg-zinc-100 px-2 py-1 text-xs text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">Reklama</span>
                    Opis odmiany na BudCare ↗
                  </a>
                )}
                <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">Ceny rosnąco · do 50 obserwacji</p>
                {refreshStatus && (
                  <p role="status" className="mt-2 max-w-xl text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                    {refreshStatus === "requesting" && "Proszę o odświeżenie w tle; dotychczasowe wyniki są już widoczne."}
                    {refreshStatus === "queued" && "Zlecono odświeżenie cen. Wyniki mogą pojawić się z opóźnieniem."}
                    {refreshStatus === "already_queued" && "Takie sprawdzenie jest już w kolejce."}
                    {refreshStatus === "queue_busy" && "Kolejka odświeżeń jest teraz pełna. Pokazuję zapisane obserwacje; spróbuj później."}
                    {refreshStatus === "fresh" && "Te dane były niedawno sprawdzane; nie dodaję kolejnego zadania."}
                    {refreshStatus === "recently_checked" && "Telefon sprawdzał ten produkt niedawno; nie dokładam kolejnego zadania."}
                    {refreshStatus === "no_match" && "Nie udało się dopasować produktu do zadania odświeżenia."}
                    {refreshStatus === "unsupported_city" && "Odświeżanie nie obsługuje jeszcze tego miasta. Wyniki z zapisanej bazy nadal są dostępne."}
                    {refreshStatus === "city_required" && "Wpisz miasto, aby poprosić o odświeżenie cen."}
                    {refreshStatus === "not_configured" && "Odświeżanie na żądanie nie jest jeszcze skonfigurowane na tym środowisku."}
                    {refreshStatus === "unavailable" && "Nie udało się dodać zadania. Pokazuję zapisane obserwacje."}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={checkForNewerResults} disabled={refreshingResults} className="rounded-xl border border-zinc-300 px-3 py-2 text-xs font-medium text-zinc-700 hover:border-emerald-600 disabled:opacity-60 dark:border-zinc-700 dark:text-zinc-300">
                  {refreshingResults ? "Sprawdzam…" : "Sprawdź ponownie"}
                </button>
                <span className="rounded-full bg-zinc-100 px-3 py-1.5 text-xs font-medium text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">{offers.length} {offers.length === 1 ? "oferta" : [2, 3, 4].includes(offers.length % 10) && ![12, 13, 14].includes(offers.length % 100) ? "oferty" : "ofert"}{offers.length === 50 ? " · maks. 50" : ""}</span>
              </div>
            </div>

            {REPORTS_ENABLED && <div className="mb-4 flex flex-col gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-900 dark:bg-emerald-950/30 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-semibold text-emerald-950 dark:text-emerald-100">Masz świeższą informację?</p>
                <p className="mt-1 text-sm text-emerald-900/80 dark:text-emerald-200/80">Dodaj cenę lub dostępność sprawdzoną bezpośrednio w aptece.</p>
              </div>
              <button type="button" onClick={() => { setReportingOffer(null); setReportSaved(false); setReportOpen(true); }} className="inline-flex shrink-0 items-center justify-center rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800 focus:outline-none focus:ring-4 focus:ring-emerald-600/25">
                Dodaj obserwację
              </button>
            </div>}

            <PriceHistory
              key={`${searchedFor.strain}|${searchedFor.product ?? ""}|${searchedFor.city}`}
              strain={searchedFor.product ? searchedFor.productStrain ?? "" : searchedFor.strain}
              product={searchedFor.product}
              city={searchedFor.city}
            />

            {offers.length === 0 ? (
              <div className="rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
                <h3 className="font-semibold">Nie znaleźliśmy obserwowanych ofert</h3>
                <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">Spróbuj wpisać miasto dokładnie tak, jak w katalogu, albo wyczyść miasto i sprawdź wyniki z całej Polski. Brak wyniku nie oznacza, że apteka nie ma produktu.</p>
              </div>
            ) : (
              <>
              {viewToggle}
              {view === "map" && displayedOffers && (
                <div className="mb-4">
                  <OffersMap offers={displayedOffers} onVisibleChange={onVisibleChange} />
                  {listedOffers && <p className="mt-3 text-sm font-medium">W widocznym obszarze: {listedOffers.length} {listedOffers.length === 1 ? "oferta" : [2, 3, 4].includes(listedOffers.length % 10) && ![12, 13, 14].includes(listedOffers.length % 100) ? "oferty" : "ofert"}</p>}
                </div>
              )}
              <ul className="space-y-3">
                {listedOffers?.map((offer, index) => (
                  <li key={`${offer.pharmacy}-${offer.product ?? "product"}-${index}`}>
                    <article className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
                      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-base font-semibold leading-snug">{offer.pharmacy || "Apteka"}</h3>
                            {offer.limited && <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-semibold text-amber-900 dark:bg-amber-950/70 dark:text-amber-200">Ograniczona dostępność w obserwacji</span>}
                            {(offer.stock_only || typeof offer.price_per_g !== "number" || !Number.isFinite(offer.price_per_g)) && <span className="rounded-full bg-zinc-100 px-2.5 py-1 text-[11px] font-semibold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">Brak zapisanej ceny</span>}
                          </div>
                          {offer.address && <p className="mt-1.5 text-sm text-zinc-600 dark:text-zinc-400">{offer.address}</p>}
                          {offer.product && <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">{offer.product}</p>}
                          {offer.availability && <p className="mt-2 text-xs text-zinc-600 dark:text-zinc-300">Zapis dostępności: {offer.availability}</p>}
                          {offer.seen_at && <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">Ostatnia obserwacja: {offer.seen_at}</p>}
                          {offer.hours && offer.hours !== offer.pharmacy && <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">Godziny: {offer.hours}</p>}
                          {offer.suspect && <p className="mt-3 text-xs font-medium text-amber-800 dark:text-amber-300">Cena odbiega od pozostałych obserwacji — potwierdź ją w aptece.</p>}
                        </div>
                        <div className="flex items-center justify-between gap-4 border-t border-zinc-100 pt-4 dark:border-zinc-800 sm:min-w-36 sm:flex-col sm:items-end sm:border-0 sm:pt-0">
                          <div className="text-right">
                            <p className="text-2xl font-semibold tabular-nums tracking-tight text-emerald-800 dark:text-emerald-300">{typeof offer.price_per_g !== "number" || !Number.isFinite(offer.price_per_g) ? "—" : `${price(offer.price_per_g)} zł`}</p>
                            <p className="text-xs text-zinc-500 dark:text-zinc-400">{typeof offer.price_per_g !== "number" || !Number.isFinite(offer.price_per_g) ? "cena do potwierdzenia" : "za gram · obserwacja"}</p>
                          </div>
                          {offer.phone && <a href={`tel:${offer.phone.replace(/[^\d+]/g, "")}`} className="inline-flex shrink-0 items-center justify-center rounded-lg border border-zinc-300 px-3 py-2 text-sm font-medium hover:border-emerald-600 hover:text-emerald-800 dark:border-zinc-700 dark:hover:text-emerald-300">Zadzwoń</a>}
                        </div>
                      </div>
                      {REPORTS_ENABLED && <div className="mt-4 border-t border-zinc-100 pt-3 dark:border-zinc-800">
                        <button type="button" onClick={() => { setReportingOffer(offer); setReportSaved(false); setReportOpen(true); }} className="text-sm font-medium text-emerald-800 underline decoration-emerald-300 underline-offset-4 hover:text-emerald-950 dark:text-emerald-300 dark:hover:text-emerald-100">Zgłoś aktualną cenę lub dostępność</button>
                      </div>}
                    </article>
                  </li>
                ))}
              </ul>
              </>
            )}
            {offers.length > 0 && <p className="mt-4 rounded-xl bg-zinc-100 px-4 py-3 text-xs leading-relaxed text-zinc-600 dark:bg-zinc-900 dark:text-zinc-400">Obserwacje pochodzą z okna do 21 dni. Ceny i dostępność mogą się zmienić; potwierdź je bezpośrednio w aptece.</p>}
          </div>
        )}
      </section>

      {reportOpen && offers !== null && searchedFor && !reportSaved && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-zinc-950/50 p-0 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setReportOpen(false); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="report-heading" className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl dark:bg-zinc-900 sm:rounded-3xl sm:p-7">
            <div className="flex items-start justify-between gap-4">
              <div><p className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-700 dark:text-emerald-400">Wkład społeczności</p><h2 id="report-heading" className="mt-2 text-xl font-semibold">Dodaj obserwację</h2><p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">Podaj tylko to, co udało Ci się potwierdzić.</p></div>
              <button type="button" onClick={() => setReportOpen(false)} aria-label="Zamknij formularz" className="rounded-lg px-2 py-1 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800">✕</button>
            </div>
            <form className="mt-5 space-y-4" onSubmit={submitPriceReport}>
              <div><label htmlFor="report-pharmacy" className="mb-1.5 block text-sm font-medium">Apteka</label><input id="report-pharmacy" required defaultValue={reportingOffer?.pharmacy ?? ""} placeholder="Nazwa apteki" className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-3 outline-none focus:border-emerald-600 focus:ring-4 focus:ring-emerald-600/10 dark:border-zinc-700 dark:bg-zinc-950" /></div>
              <div><label htmlFor="report-product" className="mb-1.5 block text-sm font-medium">Odmiana / produkt</label><input id="report-product" required defaultValue={reportingOffer?.product ?? searchedFor.strain} placeholder="Nazwa widoczna przy ofercie" className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-3 outline-none focus:border-emerald-600 focus:ring-4 focus:ring-emerald-600/10 dark:border-zinc-700 dark:bg-zinc-950" /><p className="mt-1 text-xs text-zinc-500">Jeśli nazwa na stronie apteki jest inna, wpisz ją dokładnie.</p></div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div><label htmlFor="report-price" className="mb-1.5 block text-sm font-medium">Cena za gram <span className="font-normal text-zinc-500">(opcjonalnie)</span></label><div className="relative"><input id="report-price" type="number" min="0.01" max="10000" step="0.01" placeholder="np. 65,00" className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-3 pr-10 outline-none focus:border-emerald-600 focus:ring-4 focus:ring-emerald-600/10 dark:border-zinc-700 dark:bg-zinc-950" /><span className="absolute right-3 top-3 text-sm text-zinc-500">zł</span></div></div>
                <div><label htmlFor="report-stock" className="mb-1.5 block text-sm font-medium">Dostępność</label><select id="report-stock" className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-3 outline-none focus:border-emerald-600 focus:ring-4 focus:ring-emerald-600/10 dark:border-zinc-700 dark:bg-zinc-950"><option value="available">Potwierdzona</option><option value="unavailable">Brak</option><option value="unknown">Nie udało się ustalić</option></select></div>
              </div>
              <div><label htmlFor="report-method" className="mb-1.5 block text-sm font-medium">Jak sprawdzono?</label><select id="report-method" required className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-3 outline-none focus:border-emerald-600 focus:ring-4 focus:ring-emerald-600/10 dark:border-zinc-700 dark:bg-zinc-950"><option value="phone">Telefonicznie w aptece</option><option value="in-person">Osobiście w aptece</option><option value="pharmacy-site">Na stronie apteki</option></select></div>
              <p className="rounded-xl bg-zinc-100 px-3.5 py-3 text-xs leading-relaxed text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">Zgłoszenie pokażemy jako świeżą, niezweryfikowaną obserwację. Nie dodawaj danych o sobie ani zdjęć dokumentów.</p>
              <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end"><button type="button" onClick={() => setReportOpen(false)} className="rounded-xl border border-zinc-300 px-4 py-3 text-sm font-medium hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-800">Anuluj</button><button type="submit" className="rounded-xl bg-emerald-700 px-4 py-3 text-sm font-semibold text-white hover:bg-emerald-800 focus:outline-none focus:ring-4 focus:ring-emerald-600/25">Wyślij obserwację</button></div>
            </form>
          </section>
        </div>
      )}
      {offers !== null && searchedFor && reportSaved && (
        <div role="status" className="fixed inset-x-4 bottom-4 z-40 mx-auto max-w-md rounded-2xl border border-emerald-300 bg-white p-4 shadow-2xl dark:border-emerald-800 dark:bg-zinc-900">
          <div className="flex items-start justify-between gap-3">
            <div><p className="font-semibold">Dzięki za chęć pomocy!</p><p className="mt-1 text-sm text-zinc-600 dark:text-zinc-300">To makieta — zgłoszenie nie zostało wysłane ani zapisane.</p></div>
            <button type="button" onClick={() => { setReportSaved(false); setReportOpen(false); setReportingOffer(null); }} aria-label="Zamknij" className="rounded-lg px-2 py-1 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800">✕</button>
          </div>
        </div>
      )}
    </div>
  );
}
