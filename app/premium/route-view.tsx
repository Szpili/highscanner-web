type Flag = 0 | 1 | boolean | null;
export type Stop = {
  pharmacy: string;
  address: string;
  called_at: string;
  answered: Flag;
  available: Flag;
  reserved: Flag;
  price_per_g?: number | null;
  price_note?: string;
  expiry?: string;
  phone?: string;
  product?: string;
  reserved_until?: string;
  rx_data_required?: Flag;
  needs_human?: Flag;
};
export type Order = {
  status: "nowe" | "oplacone" | "zakonczone" | "anulowane";
  strain: string;
  city: string;
  grams: number;
  reserve: boolean;
  pay_code: string;
  price_pln: number;
  calls: Stop[];
  calling?: { pharmacy: string; address: string; since: string } | null;
  next_call_from?: string;
  created_at?: string;
  max_calls: number;
};
export const money = (n: number) =>
  Number(n).toLocaleString("pl-PL", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }) + " zł";
function time(s: string, date = false) {
  const d = new Date(/Z$|[+-]\d\d:?\d\d$/i.test(s) ? s : s + "Z");
  return isNaN(+d)
    ? "—"
    : d.toLocaleString("pl-PL", {
        timeZone: "Europe/Warsaw",
        hour: "2-digit",
        minute: "2-digit",
        ...(date ? { day: "numeric", month: "long" } : {}),
      });
}
// Pytanie o dane recepty i „do sprawdzenia" nie kasują ustalonego wyniku: apteka może mieć
// lek, a nawet go odłożyć. Te flagi pokazuje info() jako uwagę pod wynikiem.
function label(c: Stop) {
  if (c.reserved === 1) return "Odłożone";
  if (c.available === 1) return "Jest";
  if (c.available === 0) return "Brak";
  if (c.answered === 0 || c.answered === false) return "Nie odebrano";
  if (c.rx_data_required) return "Zadzwoń osobiście";
  if (c.needs_human) return "Do sprawdzenia";
  return "Nie ustalono";
}
function info(c: Stop, reserve: boolean) {
  return (
    <div className="info">
      {c.phone && (
        <a href={"tel:" + c.phone.replace(/[^+0-9]/g, "")}>{c.phone}</a>
      )}
      {c.product && <span>{c.product}</span>}
      {c.available === 1 && c.price_per_g == null && (
        <span>Bez potwierdzonej ceny</span>
      )}
      {c.price_note && <span>Cena · {c.price_note}</span>}
      {c.expiry && <span>Ważność · {c.expiry}</span>}
      {c.reserved === 1 && (
        <span>Termin odłożenia · {c.reserved_until || "nie podano"}</span>
      )}
      {reserve && c.available === 1 && c.reserved !== 1 && (
        <span>
          {c.reserved === 0 ? "Nie odłożono" : "Odłożenie niepotwierdzone"}
        </span>
      )}
      {c.rx_data_required ? (
        <span>
          {c.reserved === 1
            ? "Apteka pytała o dane recepty. Przygotuj je do odbioru."
            : "Apteka wymaga danych recepty. Zadzwoń samodzielnie."}
        </span>
      ) : null}
      {c.needs_human ? <span>Ta rozmowa wymaga sprawdzenia.</span> : null}
    </div>
  );
}
export function RouteView({
  o,
  example = false,
  children,
}: {
  o: Order;
  example?: boolean;
  children?: React.ReactNode;
}) {
  const done = o.status === "zakonczone",
    live = !done && o.calling;
  const best = done
    ? o.calls.find((c) => label(c) === "Odłożone") ||
      o.calls.find((c) => label(c) === "Jest")
    : undefined;
  const count = o.calls.length;
  const title = done
    ? best
      ? (best.reserved === 1 ? "Odłożone · " : "Lek dostępny · ") +
        best.pharmacy +
        (best.reserved_until && best.reserved === 1
          ? " — " + best.reserved_until
          : "")
      : count && o.calls.every((c) => label(c) === "Brak")
        ? "Żadna z aptek nie ma leku"
        : "Nie potwierdziliśmy dostępności"
    : live
      ? "Dzwonimy do apteki"
      : o.next_call_from
        ? "Czekamy na otwarcie"
        : "Czekamy na rozmowę";
  return (
    <section className="panel" aria-live="polite">
      <div className="meta">
        <small>
          {example ? "Przykład" : done ? "Wynik" : "Przebieg zlecenia"}
        </small>
        <span>
          {count} z {o.max_calls} rozmów
        </span>
      </div>
      <h2>{title}</h2>
      {children}
      {!done && (
        <div className="progress" aria-hidden="true">
          {Array.from({ length: Math.min(o.max_calls, 5) }, (_, i) => (
            <i
              key={i}
              className={
                i < count ? "past" : i === count && live ? "current" : ""
              }
            />
          ))}
        </div>
      )}
      {best && (
        <div className="answer">
          {best.address} · {time(best.called_at, true)}
          {best.price_per_g != null && <h3>{money(best.price_per_g)} / g</h3>}
          {info(best, o.reserve)}
        </div>
      )}
      {!done && !live && o.next_call_from && (
        <p>Telefony od {time(o.next_call_from, true)} czasu polskiego.</p>
      )}
      <ol>
        {o.calls.map((c, i) =>
          c === best ? null : (
            <li
              key={c.called_at + i}
              className={["Odłożone", "Jest"].includes(label(c)) ? "yes" : ""}
            >
              <div className="row">
                <strong>{c.pharmacy}</strong>
                <b>{label(c)}</b>
              </div>
              <p>
                {c.address} · {time(c.called_at)}
              </p>
              {c.price_per_g != null && (
                <strong>{money(c.price_per_g)} / g</strong>
              )}
              {info(c, o.reserve)}
            </li>
          ),
        )}
        {live && (
          <li className="now">
            <div className="activeCall">
              <div className="row">
                <strong>{live.pharmacy}</strong>
                <b>W trakcie</b>
              </div>
              <p>
                {live.address} · od {time(live.since)}
              </p>
            </div>
          </li>
        )}
        {!done &&
          Array.from(
            {
              length: Math.max(
                0,
                Math.min(5, o.max_calls) - count - Number(!!live),
              ),
            },
            (_, i) => (
              <li className="empty" key={"slot" + i}>
                Miejsce {count + Number(!!live) + i + 1}
              </li>
            ),
          )}
      </ol>
      {!done && (
        <p>
          Możemy zakończyć wcześniej. Puste miejsca to możliwe kolejne rozmowy.
        </p>
      )}
    </section>
  );
}
