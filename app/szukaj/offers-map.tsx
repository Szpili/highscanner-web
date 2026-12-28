"use client";

// Widok mapy wyników (issue #2, „jak na Airbnb”). Leaflet + kafelki OpenStreetMap, jak mapa
// w panelu Weed-Bot: bez Google Maps, bez cookies i bez zewnętrznych skryptów (Leaflet jest w bundlu).
import "leaflet/dist/leaflet.css";
import { useEffect, useRef, useState } from "react";
import type { CircleMarker, LatLngBounds, Map as LeafletMap } from "leaflet";

export type MapOffer = {
  pharmacy: string;
  address: string | null;
  phone: string | null;
  price_per_g: number | null;
  limited: boolean;
  suspect: boolean;
  availability: string | null;
  hours: string | null;
  product: string | null;
  seen_at: string | null;
  last_seen?: string | null;
  stock_only?: boolean;
  lat?: number | null;
  lng?: number | null;
};

type Located = MapOffer & { lat: number; lng: number };

function hasPrice(offer: MapOffer) {
  return typeof offer.price_per_g === "number" && Number.isFinite(offer.price_per_g);
}

function price(value: number | null) {
  return typeof value === "number" && Number.isFinite(value)
    ? value.toLocaleString("pl-PL", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : "—";
}

function escapeHtml(text: string) {
  return text.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]!);
}

function popupHtml(offer: Located, cheapest: boolean) {
  const nav = `https://www.openstreetmap.org/directions?to=${offer.lat}%2C${offer.lng}#map=16/${offer.lat}/${offer.lng}`;
  const tel = offer.phone ? offer.phone.replace(/[^\d+]/g, "") : "";
  return `<div class="hs-pop">
    ${cheapest ? `<span class="hs-pop-best">Najtaniej na mapie</span>` : ""}
    <b>${escapeHtml(offer.pharmacy || "Apteka")}</b>
    ${offer.address ? `<div>${escapeHtml(offer.address)}</div>` : ""}
    <div class="hs-pop-price">${hasPrice(offer) ? `${price(offer.price_per_g)} zł/g` : "cena do potwierdzenia"}</div>
    ${offer.product ? `<div class="hs-pop-muted">${escapeHtml(offer.product)}</div>` : ""}
    ${offer.availability ? `<div class="hs-pop-stock">Dostępność: ${escapeHtml(offer.availability)}</div>` : offer.stock_only ? `<div class="hs-pop-stock">Na stanie (bez zapisanej ceny)</div>` : ""}
    ${offer.limited ? `<div class="hs-pop-warn">Ograniczona dostępność w obserwacji</div>` : ""}
    ${offer.suspect ? `<div class="hs-pop-warn">Cena odbiega od innych — potwierdź w aptece</div>` : ""}
    ${offer.seen_at || offer.last_seen ? `<div class="hs-pop-muted">Odczyt: ${escapeHtml((offer.seen_at || offer.last_seen) as string)}</div>` : ""}
    ${offer.hours ? `<div class="hs-pop-muted">Godziny: ${escapeHtml(offer.hours)}</div>` : ""}
    <div class="hs-pop-links">
      <a href="${nav}" target="_blank" rel="noopener">Nawiguj ↗</a>
      ${tel ? `<a href="tel:${escapeHtml(tel)}">Zadzwoń</a>` : ""}
    </div>
  </div>`;
}

export default function OffersMap({
  offers,
  onVisibleChange,
}: {
  offers: MapOffer[];
  onVisibleChange: (visible: MapOffer[] | null) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const [ready, setReady] = useState(false);
  const leafletRef = useRef<typeof import("leaflet") | null>(null);
  const meRef = useRef<CircleMarker | null>(null);
  const [locating, setLocating] = useState(false);
  const [locateError, setLocateError] = useState("");

  // „Moja okolica”: lokalizacja tylko po kliknięciu, tylko w przeglądarce (nie idzie na nasz serwer).
  function locateMe() {
    const map = mapRef.current;
    const L = leafletRef.current;
    if (!map || !L) return;
    if (!("geolocation" in navigator)) {
      setLocateError("Ta przeglądarka nie udostępnia lokalizacji.");
      return;
    }
    setLocating(true);
    setLocateError("");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (map !== mapRef.current) return;
        setLocating(false);
        const here: [number, number] = [pos.coords.latitude, pos.coords.longitude];
        if (meRef.current) meRef.current.setLatLng(here);
        else meRef.current = L.circleMarker(here, { radius: 8, color: "#1d4ed8", weight: 3, fillColor: "#3b82f6", fillOpacity: 0.9 }).bindTooltip("Tu jesteś", { permanent: true, direction: "top", offset: [0, -18] }).addTo(map);
        map.setView(here, 13);
      },
      (err) => {
        if (map !== mapRef.current) return;
        setLocating(false);
        meRef.current?.remove();
        meRef.current = null;
        setLocateError(err.code === err.PERMISSION_DENIED ? "Brak zgody na lokalizację. Możesz ją włączyć w ustawieniach przeglądarki." : "Nie udało się ustalić lokalizacji.");
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
    );
  }

  const located = offers.filter(
    (o): o is Located => typeof o.lat === "number" && typeof o.lng === "number" && Number.isFinite(o.lat) && Number.isFinite(o.lng),
  );
  const missing = offers.length - located.length;

  useEffect(() => {
    let cancelled = false;
    let map: LeafletMap | null = null;
    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled || !containerRef.current) return;
      leafletRef.current = L;
      setLocating(false);
      setLocateError("");

      map = L.map(containerRef.current, { scrollWheelZoom: false, zoomControl: true, attributionControl: true });
      mapRef.current = map;
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
      }).addTo(map);

      // Najtańsza pewna cena (pełna dostępność, nie podejrzana) dostaje wyróżnioną pinezkę.
      const priced = located.filter((o) => hasPrice(o) && !o.suspect);
      const best = priced.length ? Math.min(...priced.map((o) => o.price_per_g as number)) : null;

      // Kilka produktów w tej samej aptece = jedna pinezka z najniższą ceną.
      const byPlace = new Map<string, Located>();
      for (const o of located) {
        const key = `${o.lat.toFixed(5)},${o.lng.toFixed(5)}`;
        const prev = byPlace.get(key);
        if (!prev || (hasPrice(o) && (!hasPrice(prev) || (o.price_per_g as number) < (prev.price_per_g as number)))) byPlace.set(key, o);
      }

      const points = [...byPlace.values()].map((o) => [o.lat, o.lng] as [number, number]);
      if (points.length) map.fitBounds(L.latLngBounds(points), { padding: [36, 36], maxZoom: 14 });
      else map.setView([52.07, 19.48], 6); // środek Polski

      for (const o of byPlace.values()) {
        const cheapest = best !== null && o.price_per_g === best && !o.suspect;
        const label = hasPrice(o) ? `${Math.round(o.price_per_g as number)} zł` : "jest";
        const icon = L.divIcon({
          className: "hs-pin-wrap",
          html: `<span class="hs-pin${cheapest ? " hs-pin-best" : ""}${o.limited ? " hs-pin-limited" : ""}">${label}</span>`,
          iconSize: undefined,
          iconAnchor: [24, 14],
        });
        const marker = L.marker([o.lat, o.lng], { icon, riseOnHover: true, riseOffset: 2000, zIndexOffset: cheapest ? 1000 : 0, title: o.pharmacy || "Apteka" })
          .bindPopup(popupHtml(o, cheapest), { maxWidth: 260 })
          .addTo(map);
        const pin = marker.getElement();
        pin?.setAttribute("aria-label", `${o.pharmacy || "Apteka"}, ${hasPrice(o) ? price(o.price_per_g) + " zł za gram" : "brak ceny"}`);
      }

      const report = () => {
        const b: LatLngBounds = map!.getBounds();
        onVisibleChange(located.filter((o) => b.contains([o.lat, o.lng])));
      };
      map.on("moveend", report);
      report();
      setReady(true);
    })();

    return () => {
      cancelled = true;
      map?.remove();
      mapRef.current = null;
      meRef.current = null;
      onVisibleChange(null);
    };
    // Mapa budowana od nowa przy nowych wynikach.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offers]);

  return (
    <div>
      {/* isolate: panele Leafleta (z-index 400+) nie wchodzą na przyklejony nagłówek strony */}
      <div className="relative isolate z-0 overflow-hidden rounded-2xl border border-zinc-200 dark:border-zinc-800">
        <div ref={containerRef} className="h-[420px] w-full bg-zinc-100 sm:h-[480px] dark:bg-zinc-900" aria-label="Mapa aptek z wynikami" role="region" />
        {!ready && <div className="absolute inset-0 flex items-center justify-center text-sm text-zinc-500">Ładuję mapę…</div>}
        {ready && (
          <button type="button" onClick={locateMe} disabled={locating} className="absolute right-3 top-3 z-[1000] min-h-11 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs font-semibold text-zinc-800 shadow-md hover:border-emerald-600 disabled:cursor-wait disabled:opacity-70">
            {locating ? "Szukam…" : "◎ Moja okolica"}
          </button>
        )}
      </div>
      {locateError && <p role="alert" className="mt-2 text-xs text-rose-700 dark:text-rose-300">{locateError}</p>}
      <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
        Przybliż mapę, jeśli ceny się nakładają. Przesuń mapę — lista poniżej pokazuje apteki z widocznego obszaru. Zielona pinezka = najtaniej, „jest” = na stanie bez zapisanej ceny, przerywana ramka = ostatnie sztuki.
        {missing > 0 && ` ${missing} ${missing === 1 ? "oferta nie ma" : "ofert nie ma"} współrzędnych, więc widać ją tylko w widoku Lista.`}
      </p>
    </div>
  );
}
