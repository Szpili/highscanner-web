"use client";

import { KeyboardEvent, PointerEvent, useEffect, useId, useMemo, useRef, useState } from "react";

export type HistoryPoint = { date: string; median: number; min: number; pharmacies: number };
type HistoryResponse = { points?: HistoryPoint[]; unit?: string; error?: string };

const DAY = 86_400_000;
const PERIODS = [30, 90] as const;
// Dłuższa przerwa w odczytach = przerwa w linii. Nie rysujemy ceny, której nikt nie widział.
const MAX_GAP_DAYS = 7;
// Tyle dni backend trzyma ostatnią cenę apteki (HISTORY_CARRY_DAYS).
const PRICE_VALID_DAYS = 14;
// Poniżej tylu aptek ostrzegamy, że mediana skacze od pojedynczej zmiany ceny.
const FEW_PHARMACIES = 4;
const HEIGHT = 220;
const PAD = { top: 14, right: 14, bottom: 26, left: 44 };
const SERIES = [
  { key: "median", label: "Mediana aptek", color: "#059669" },
  { key: "min", label: "Najniższa cena", color: "#2a78d6" },
] as const;

const toTime = (date: string) => Date.parse(`${date}T00:00:00Z`);
const zl = (value: number) => value.toLocaleString("pl-PL", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dayLabel = (time: number, long = false) =>
  new Date(time).toLocaleDateString("pl-PL", { day: "numeric", month: long ? "long" : "short", timeZone: "UTC" });
const pharmaciesLabel = (count: number) => `${count} ${count === 1 ? "apteka" : [2, 3, 4].includes(count % 10) && ![12, 13, 14].includes(count % 100) ? "apteki" : "aptek"}`;

function niceTicks(low: number, high: number) {
  const span = Math.max(high - low, 2);
  const step = [1, 2, 5, 10, 20, 50, 100, 200].find((candidate) => span / candidate <= 4) ?? 500;
  const from = Math.max(0, Math.floor(low / step) * step);
  const to = Math.max(Math.ceil(high / step) * step, from + step);
  return Array.from({ length: Math.round((to - from) / step) + 1 }, (_, index) => from + index * step);
}

function Chart({ points, days, unit, today }: { points: HistoryPoint[]; days: number; unit: string; today: number }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState<number | null>(null);

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  const dismissed = useRef(false);
  const tooltipOpen = active !== null;
  useEffect(() => {
    if (!tooltipOpen) return;
    function dismiss(event: globalThis.KeyboardEvent) {
      if (event.key === "Escape") {
        dismissed.current = true;
        setActive(null);
      }
    }
    document.addEventListener("keydown", dismiss);
    return () => document.removeEventListener("keydown", dismiss);
  }, [tooltipOpen]);

  const start = today - (days - 1) * DAY;
  const ticks = niceTicks(Math.min(...points.map((p) => p.min)), Math.max(...points.map((p) => p.median)));
  const x = (time: number) => PAD.left + ((time - start) / (today - start)) * (width - PAD.left - PAD.right);
  const y = (value: number) => PAD.top + (1 - (value - ticks[0]) / (ticks[ticks.length - 1] - ticks[0])) * (HEIGHT - PAD.top - PAD.bottom);

  const segments: HistoryPoint[][] = [];
  for (const point of points) {
    const segment = segments[segments.length - 1];
    if (segment && toTime(point.date) - toTime(segment[segment.length - 1].date) <= MAX_GAP_DAYS * DAY) segment.push(point);
    else segments.push([point]);
  }

  const dateTicks = [0, 1, 2, 3].map((index) => start + Math.round(((days - 1) * index) / 3) * DAY);
  const shown = active === null ? null : points[active] ?? null;
  const shownX = shown ? x(toTime(shown.date)) : 0;

  function onPointer(event: PointerEvent<SVGSVGElement>) {
    if (dismissed.current && event.type === "pointermove") return;
    dismissed.current = false;
    const pointer = event.clientX - event.currentTarget.getBoundingClientRect().left;
    let nearest = 0;
    points.forEach((point, index) => {
      if (Math.abs(x(toTime(point.date)) - pointer) < Math.abs(x(toTime(points[nearest].date)) - pointer)) nearest = index;
    });
    setActive(nearest);
  }

  function onKeyDown(event: KeyboardEvent<SVGSVGElement>) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    dismissed.current = false;
    const step = event.key === "ArrowLeft" ? -1 : 1;
    setActive((index) => Math.min(points.length - 1, Math.max(0, (index ?? points.length - 1) + step)));
  }

  return (
    <div ref={boxRef} className="relative" style={{ height: HEIGHT }}>
      {width > 0 && (
        <svg
          width={width}
          height={HEIGHT}
          role="img"
          tabIndex={0}
          aria-label={`Wykres ceny z ostatnich ${days} dni. Użyj strzałek w lewo i w prawo. Te same liczby są w tabeli pod wykresem.`}
          className="block touch-pan-y rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
          onPointerMove={onPointer}
          onPointerDown={onPointer}
          onPointerLeave={() => { dismissed.current = false; setActive(null); }}
          onFocus={(event) => { if (event.currentTarget.matches(":focus-visible")) { dismissed.current = false; setActive(points.length - 1); } }}
          onBlur={() => setActive(null)}
          onKeyDown={onKeyDown}
        >
          {ticks.map((tick) => (
            <g key={tick}>
              <line x1={PAD.left} x2={width - PAD.right} y1={y(tick)} y2={y(tick)} className="stroke-zinc-200 dark:stroke-zinc-800" />
              <text x={PAD.left - 8} y={y(tick) + 4} textAnchor="end" className="fill-zinc-500 text-[11px] tabular-nums dark:fill-zinc-400">{tick} zł</text>
            </g>
          ))}
          {dateTicks.map((tick, index) => (
            <text key={tick} x={x(tick)} y={HEIGHT - 6} textAnchor={index === 0 ? "start" : index === 3 ? "end" : "middle"} className="fill-zinc-500 text-[11px] dark:fill-zinc-400">{dayLabel(tick)}</text>
          ))}
          {shown && <line x1={shownX} x2={shownX} y1={PAD.top} y2={HEIGHT - PAD.bottom} className="stroke-zinc-400 dark:stroke-zinc-500" />}
          {SERIES.map((series) => segments.map((segment) => segment.length > 1 ? (
            <polyline
              key={`${series.key}-${segment[0].date}`}
              fill="none"
              stroke={series.color}
              strokeWidth={series.key === "median" ? 3 : 2}
              strokeDasharray={series.key === "min" ? "5 4" : undefined}
              strokeLinejoin="round"
              strokeLinecap="round"
              points={segment.map((point) => `${x(toTime(point.date))},${y(point[series.key])}`).join(" ")}
            />
          ) : (
            <circle key={`${series.key}-${segment[0].date}`} cx={x(toTime(segment[0].date))} cy={y(segment[0][series.key])} r={series.key === "median" ? 5 : 3} fill={series.color} />
          )))}
          {shown && SERIES.map((series) => (
            <circle key={series.key} cx={shownX} cy={y(shown[series.key])} r={series.key === "median" ? 7 : 4} fill={series.color} strokeWidth={2} className="stroke-white dark:stroke-zinc-900" />
          ))}
        </svg>
      )}
      {shown && (
        <div
          className="pointer-events-none absolute top-0 z-10 w-52 max-w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs shadow-lg dark:border-zinc-700 dark:bg-zinc-950"
          style={shownX > width / 2 ? { right: `clamp(0px, ${width - shownX + 12}px, calc(100% - 13rem))` } : { left: `clamp(0px, ${shownX + 12}px, calc(100% - 13rem))` }}
        >
          <p className="font-medium text-zinc-600 dark:text-zinc-300">{dayLabel(toTime(shown.date), true)}</p>
          {SERIES.map((series) => (
            <p key={series.key} className="mt-1 flex items-center gap-2">
              <span className={`w-4 shrink-0 border-t-2 ${series.key === "min" ? "border-dashed" : ""}`} style={{ borderColor: series.color }} aria-hidden="true" />
              <strong className="tabular-nums">{zl(shown[series.key])} zł{unit}</strong>
              <span className="text-zinc-500 dark:text-zinc-400">{series.label.toLocaleLowerCase("pl-PL")}</span>
            </p>
          ))}
          <p className="mt-1 text-zinc-500 dark:text-zinc-400">{pharmaciesLabel(shown.pharmacies)}</p>
        </div>
      )}
    </div>
  );
}

/** Historia ceny dla bieżących wyników (issue #3). Pobierana dopiero po rozwinięciu. */
export default function PriceHistory({ strain, product, city }: { strain: string; product?: string; city: string }) {
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const [days, setDays] = useState<(typeof PERIODS)[number]>(30);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ points: HistoryPoint[]; unit: string; today: number } | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open || result) return;
    const controller = new AbortController();
    fetch("/api/search", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ action: "history", strain, city, ...(product ? { product } : {}) }),
      cache: "no-store",
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(9000)]),
    })
      .then(async (response) => {
        const data = (await response.json().catch(() => null)) as HistoryResponse | null;
        if (!response.ok || !Array.isArray(data?.points)) throw new Error("history unavailable");
        setResult({ points: data.points, unit: data.unit ?? "/g", today: Math.floor(Date.now() / DAY) * DAY });
      })
      .catch(() => { if (!controller.signal.aborted) setError("Nie udało się pobrać historii ceny."); });
    return () => controller.abort();
  }, [open, result, attempt, strain, product, city]);

  const points = useMemo(() => {
    if (!result) return [];
    return result.points.filter((point) => toTime(point.date) > result.today - days * DAY);
  }, [result, days]);
  const last = points[points.length - 1];
  const average = points.length ? points.reduce((sum, point) => sum + point.median, 0) / points.length : 0;
  const place = city || "cała Polska";

  return (
    <section className="mb-4 rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
      <h3>
        <button type="button" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen((value) => !value)} className="flex w-full items-center justify-between gap-3 rounded-2xl px-5 py-4 text-left">
          <span>
            <span className="block text-sm font-semibold">Historia ceny</span>
            <span className="block text-xs text-zinc-500 dark:text-zinc-400">Jak zmieniała się cena · {place}</span>
          </span>
          <span className={`text-emerald-700 transition-transform dark:text-emerald-400 ${open ? "rotate-180" : ""}`} aria-hidden="true">▾</span>
        </button>
      </h3>
      {open && (
        <div id={panelId} className="border-t border-zinc-100 px-5 pb-5 pt-4 dark:border-zinc-800">
          {error ? (
            <p role="alert" className="text-sm text-zinc-600 dark:text-zinc-400">
              {error}{" "}
              <button type="button" onClick={() => { setError(""); setAttempt((value) => value + 1); }} className="font-medium text-emerald-700 underline underline-offset-2 dark:text-emerald-400">Spróbuj ponownie</button>
            </p>
          ) : !result ? (
            <div className="animate-pulse rounded-lg bg-zinc-100 dark:bg-zinc-800" style={{ height: HEIGHT }} role="status" aria-label="Ładuję historię ceny" />
          ) : (
            <>
              <div className="mb-3 inline-flex rounded-lg border border-zinc-300 p-0.5 dark:border-zinc-700" role="group" aria-label="Okres">
                {PERIODS.map((period) => (
                  <button key={period} type="button" aria-pressed={days === period} onClick={() => setDays(period)} className={`min-h-11 rounded-md px-4 py-2 text-sm font-medium ${days === period ? "bg-emerald-700 text-white" : "text-zinc-600 dark:text-zinc-300"}`}>{period} dni</button>
                ))}
              </div>
              {points.length < 2 ? (
                <p className="text-sm text-zinc-600 dark:text-zinc-400">
                  {last
                    ? `Mamy tylko jeden dzień z cenami w tym okresie (${dayLabel(toTime(last.date), true)}: mediana ${zl(last.median)} zł${result.unit}). To za mało na wykres.`
                    : `Nie mamy cen z ostatnich ${days} dni dla tego wyboru.`}
                  {days === 30 && result.points.length > points.length && result.points.length > 1 ? " Sprawdź 90 dni." : city ? " Spróbuj bez miasta, dla całej Polski." : ""}
                </p>
              ) : (
                <>
                  <p className="text-sm [&_strong]:whitespace-nowrap">
                    Ostatnio ({dayLabel(toTime(last.date), true)}) <strong>{zl(last.median)} zł{result.unit}</strong>, średnia z dni z odczytami <strong>{zl(average)} zł{result.unit}</strong>.
                  </p>
                  <div className="mb-2 mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-600 dark:text-zinc-300">
                    {SERIES.map((series) => (
                      <span key={series.key} className="inline-flex items-center gap-1.5"><span className={`w-6 border-t-2 ${series.key === "min" ? "border-dashed" : ""}`} style={{ borderColor: series.color }} aria-hidden="true" />{series.label}</span>
                    ))}
                  </div>
                  <Chart key={days} points={points} days={days} unit={result.unit} today={result.today} />
                  <p className="mt-3 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                    Dni z odczytami: {points.length} z {days}{toTime(points[0].date) > result.today - (days - MAX_GAP_DAYS) * DAY ? `, pierwszy ${dayLabel(toTime(points[0].date), true)}` : ""}. Cena apteki liczy się do kolejnego odczytu, najwyżej {PRICE_VALID_DAYS} dni. Bez ostatnich sztuk. Linie urywają się, gdy odczyty dzieli ponad {MAX_GAP_DAYS} dni.{last.pharmacies < FEW_PHARMACIES ? ` Ostatni wynik opiera się na małej liczbie aptek (${last.pharmacies}), więc jedna zmiana ceny mocno przesuwa medianę.` : ""}
                  </p>
                  <details className="mt-3 text-xs">
                    <summary className="min-h-9 cursor-pointer py-2 font-medium text-emerald-700 dark:text-emerald-400">Pokaż liczby w tabeli</summary>
                    <div className="mt-2 max-h-64 overflow-auto">
                      <table className="w-full text-left tabular-nums">
                        <thead className="text-zinc-500 dark:text-zinc-400"><tr><th className="py-1 pr-3 font-medium">Dzień</th><th className="py-1 pr-3 font-medium">Mediana</th><th className="py-1 pr-3 font-medium">Najniższa</th><th className="py-1 font-medium">Apteki</th></tr></thead>
                        <tbody>
                          {points.slice().reverse().map((point) => (
                            <tr key={point.date} className="border-t border-zinc-100 dark:border-zinc-800"><td className="py-1 pr-3">{dayLabel(toTime(point.date))}</td><td className="py-1 pr-3">{zl(point.median)} zł</td><td className="py-1 pr-3">{zl(point.min)} zł</td><td className="py-1">{point.pharmacies}</td></tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </details>
                </>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}
