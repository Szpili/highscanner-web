import { NextResponse } from "next/server";

const API_ROOT = "https://api.highscanner.pl/api/prices";
const API_ORIGIN = "https://api.highscanner.pl";
// Ile najtańszych produktów z listy trafia na mapę i ile zapytań naraz. Cała Polska jest wolna
// (~3 s na produkt), więc tam mniej; razem musi się zmieścić w limicie funkcji Vercela.
const MAP_PRODUCTS_CITY = 12;
const MAP_PRODUCTS_POLAND = 6;
const MAP_CONCURRENCY = 3;
const MAP_DEADLINE_MS = 8000;

type SearchRequest =
  | { action: "bootstrap" }
  | { action: "results"; strain?: string; product?: string; city?: string; fresh?: boolean }
  | { action: "catalog"; q?: string; city?: string }
  | { action: "catalog_map"; products?: unknown; city?: string }
  | { action: "history"; strain?: string; product?: string; city?: string }
  | { action: "request_refresh"; strain: string; city: string };

async function fetchApi(path: string, fresh = false, revalidate = 60) {
  const response = await fetch(`${API_ROOT}${path}`, {
    headers: { accept: "application/json" },
    ...(fresh ? { cache: "no-store" as const } : { next: { revalidate } }),
    signal: AbortSignal.timeout(6500),
  });

  if (!response.ok) throw new Error("upstream unavailable");
  return response.json() as Promise<unknown>;
}

async function budcareUrl(name: string): Promise<string | null> {
  // Link do opisu odmiany na BudCare (umowa ad-for-ad, UTM dokleja backend). Błąd = brak linku, nigdy nie psuje wyników.
  try {
    const data = (await fetchApi(`/budcare?${new URLSearchParams({ name }).toString()}`)) as { url?: unknown };
    return typeof data?.url === "string" && data.url.startsWith("https://budcare.pl/") ? data.url : null;
  } catch {
    return null;
  }
}

function json(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store, max-age=0" },
  });
}

export async function POST(request: Request) {
  let body: SearchRequest | null = null;
  try {
    body = (await request.json()) as SearchRequest;
  } catch {
    return json({ error: "Nieprawidłowe żądanie." }, 400);
  }

  if (!body || typeof body !== "object" || !("action" in body)) {
    return json({ error: "Nieprawidłowe żądanie." }, 400);
  }

  if (body.action === "bootstrap") {
    const [strainsResult, freshnessResult] = await Promise.allSettled([
      fetchApi("/strains"),
      fetchApi("/freshness"),
    ]);

    if (strainsResult.status !== "fulfilled" || !Array.isArray(strainsResult.value)) {
      return json({ error: "Nie udało się pobrać katalogu odmian." }, 502);
    }

    return json({
      strains: strainsResult.value,
      freshness: freshnessResult.status === "fulfilled" ? freshnessResult.value : null,
    });
  }

  if (body.action === "catalog") {
    // Marka + odmiana w jednym polu („four 20 pharma mac-1") albo samo miasto = cały katalog miasta.
    const q = typeof body.q === "string" ? body.q.trim() : "";
    const city = typeof body.city === "string" ? body.city.trim() : "";
    if (q.length > 100 || city.length > 100) return json({ error: "Za długie zapytanie." }, 400);
    if (!q && !city) return json({ error: "Wpisz odmianę, markę albo miasto." }, 400);
    const params = new URLSearchParams({ q, city, limit: "150" });
    try {
      const items = await fetchApi(`/catalog?${params.toString()}`);
      if (!Array.isArray(items)) throw new Error("invalid response");
      return json({ items });
    } catch {
      return json({ error: "Chwilowo nie można połączyć się z bazą ofert." }, 502);
    }
  }

  if (body.action === "catalog_map") {
    // Mapa dla listy produktów (marka albo samo miasto): oferty kilkunastu najtańszych produktów
    // naraz, jedna pinezka na aptekę z jej najtańszym produktem.
    const city = typeof body.city === "string" ? body.city.trim() : "";
    if (city.length > 100) return json({ error: "Sprawdź nazwę miasta." }, 400);
    // Pozycja = nazwa produktu albo { product, strain } (para z katalogu: odmiany jednego produktu
    // mają różne apteki, więc bez odmiany każda pokazywała te same oferty).
    type MapItem = { product: string; strain: string };
    const seen = new Set<string>();
    const products: MapItem[] = [];
    for (const raw of Array.isArray(body.products) ? body.products : []) {
      const item = typeof raw === "string" ? { product: raw, strain: "" } : raw && typeof raw === "object" ? (raw as Record<string, unknown>) : null;
      const product = typeof item?.product === "string" ? item.product.trim() : "";
      const strain = typeof item?.strain === "string" ? item.strain.trim() : "";
      if (product.length < 2 || product.length > 160 || strain.length > 100) continue;
      const key = `${product}|${strain.toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      products.push({ product, strain });
      if (products.length >= (city ? MAP_PRODUCTS_CITY : MAP_PRODUCTS_POLAND)) break;
    }
    if (!products.length) return json({ error: "Brak produktów do pokazania na mapie." }, 400);
    const started = Date.now();
    const fetchProduct = async ({ product, strain }: MapItem) => {
      const params = new URLSearchParams({ product, limit: "50" });
      if (strain) params.set("strain", strain);
      if (city) params.set("city", city);
      const rows = await fetchApi(`?${params.toString()}`);
      if (!Array.isArray(rows)) throw new Error("invalid response");
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      return rows.map(({ product_url, profile_url, price, ...rest }) => ({ ...rest, price_per_g: price ?? null, product }));
    };
    // Po kilka naraz (20 równoległych zapytań zatykało backend i wszystkie padały na timeout).
    // Po terminie nie zaczynamy kolejnych; pokazujemy to, co już przyszło.
    const settled: PromiseSettledResult<Awaited<ReturnType<typeof fetchProduct>>>[] = [];
    for (let i = 0; i < products.length && Date.now() - started < MAP_DEADLINE_MS / 2; i += MAP_CONCURRENCY) {
      settled.push(...(await Promise.allSettled(products.slice(i, i + MAP_CONCURRENCY).map(fetchProduct))));
    }
    const ok = settled.filter((r) => r.status === "fulfilled");
    if (!ok.length) return json({ error: "Chwilowo nie można połączyć się z bazą ofert." }, 502);
    type Row = Record<string, unknown> & { price_per_g: number | null; suspect?: boolean };
    const best = new Map<string, Row>();
    const score = (r: Row) => (typeof r.price_per_g === "number" && !r.suspect ? r.price_per_g : Number.POSITIVE_INFINITY);
    for (const r of ok.flatMap((x) => (x as PromiseFulfilledResult<Row[]>).value)) {
      const key = `${r.pharmacy ?? ""}|${r.address ?? ""}`;
      const prev = best.get(key);
      if (!prev || score(r) < score(prev)) best.set(key, r);
    }
    return json({ results: [...best.values()], products: products.length });
  }

  if (body.action === "results" && typeof body.product === "string") {
    const product = body.product.trim();
    if (product.length < 2 || product.length > 160) return json({ error: "Wybierz produkt z listy." }, 400);
    const city = typeof body.city === "string" ? body.city.trim() : "";
    if (city.length > 100) return json({ error: "Sprawdź nazwę miasta." }, 400);
    const strain = typeof body.strain === "string" && body.strain.trim().length >= 2 && body.strain.trim().length <= 100 ? body.strain.trim() : "";
    const params = new URLSearchParams({ product, limit: "50" });
    // Odmiana z pary katalogu zawęża oferty: jeden produkt bywa kilkoma odmianami w różnych aptekach.
    if (strain) params.set("strain", strain);
    if (city) params.set("city", city);
    try {
      const [results, budcare_url] = await Promise.all([fetchApi(`?${params.toString()}`, body.fresh === true), budcareUrl(strain || product)]);
      if (!Array.isArray(results)) throw new Error("invalid response");
      // /api/prices ma „price"; UI oczekuje kształtu z /by_strain („price_per_g", „product").
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      return json({ budcare_url, results: results.map(({ product_url, profile_url, price, ...rest }) => ({ ...rest, price_per_g: price ?? null, product })) });
    } catch {
      return json({ error: "Chwilowo nie można połączyć się z bazą ofert." }, 502);
    }
  }

  if (body.action === "results") {
    if (typeof body.strain !== "string" || body.strain.trim().length < 2 || body.strain.trim().length > 100) {
      return json({ error: "Wybierz odmianę z listy." }, 400);
    }

    const city = typeof body.city === "string" ? body.city.trim() : "";
    if (city.length > 100) return json({ error: "Sprawdź nazwę miasta." }, 400);

    const params = new URLSearchParams({ strain: body.strain.trim(), limit: "50" });
    if (city) params.set("city", city);

    try {
      const [results, budcare_url] = await Promise.all([fetchApi(`/by_strain?${params.toString()}`, body.fresh === true), budcareUrl(body.strain.trim())]);
      if (!Array.isArray(results)) throw new Error("invalid response");
      // Linki do źródła danych nie wychodzą do przeglądarki (UI ich nie używa).
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      return json({ budcare_url, results: results.map(({ product_url, profile_url, ...rest }) => rest) });
    } catch {
      return json({ error: "Chwilowo nie można połączyć się z bazą ofert." }, 502);
    }
  }

  if (body.action === "history") {
    // Historia ceny odmiany albo produktu; miasto puste = cała Polska.
    const strain = typeof body.strain === "string" ? body.strain.trim() : "";
    const product = typeof body.product === "string" ? body.product.trim() : "";
    const city = typeof body.city === "string" ? body.city.trim() : "";
    if (strain.length > 100 || product.length > 160 || city.length > 100) return json({ error: "Za długie zapytanie." }, 400);
    if (strain.length < 2 && product.length < 2) return json({ error: "Wybierz odmianę z listy." }, 400);
    const params = new URLSearchParams({ days: "90" });
    if (strain) params.set("strain", strain);
    if (product) params.set("product", product);
    if (city) params.set("city", city);
    try {
      const history = (await fetchApi(`/history?${params.toString()}`, false, 600)) as { points?: unknown; unit?: unknown } | null;
      if (!Array.isArray(history?.points)) throw new Error("invalid response");
      return json({ points: history.points, unit: history.unit === "/op." ? "/op." : "/g" });
    } catch {
      return json({ error: "Chwilowo nie można pobrać historii ceny." }, 502);
    }
  }

  if (body.action === "request_refresh") {
    if (typeof body.strain !== "string" || body.strain.trim().length < 2 || body.strain.trim().length > 100) {
      return json({ error: "Wybierz odmianę z listy." }, 400);
    }
    if (typeof body.city !== "string" || body.city.trim().length < 2 || body.city.trim().length > 80) {
      return json({ status: "city_required" });
    }

    // The credential stays on the server. The phone fleet consumes the normal
    // /api/tasks/next queue; a web search only asks the backend to seed a job.
    const key = process.env.HIGHSCANNER_WEB_REFRESH_KEY;
    if (!key) return json({ status: "not_configured" });

    try {
      const response = await fetch(`${API_ORIGIN}/api/demand/refresh`, {
        method: "POST",
        headers: {
          accept: "application/json",
          "content-type": "application/json",
          "x-web-refresh-key": key,
        },
        body: JSON.stringify({ strain: body.strain.trim(), city: body.city.trim() }),
        cache: "no-store",
        signal: AbortSignal.timeout(5000),
      });
      const result = (await response.json().catch(() => null)) as Record<string, unknown> | null;
      if (!response.ok || !result || typeof result.status !== "string") {
        return json({ status: "unavailable" });
      }
      return json({ status: result.status });
    } catch {
      return json({ status: "unavailable" });
    }
  }

  return json({ error: "Nieobsługiwane żądanie." }, 400);
}
