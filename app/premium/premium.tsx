"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { fee } from "./config";
import { sample, scenes } from "./demo";
import { money, RouteView, type Order } from "./route-view";

function errorText(code: number, lookup = false) {
  if (code === 429) return "Za dużo prób. Odczekaj minutę.";
  if (code === 404)
    return lookup
      ? "Nie znaleźliśmy zlecenia. Sprawdź prywatny link lub spróbuj później."
      : "Usługa jest jeszcze nieczynna.";
  if (code === 400 || code === 422)
    return lookup
      ? "Nieprawidłowy link do zlecenia."
      : "Sprawdź dane formularza.";
  return "Nie udało się połączyć z usługą. Spróbuj później.";
}
async function request(
  method: string,
  token = "",
  body?: object,
  signal?: AbortSignal,
) {
  const res = await fetch("/api/premium/orders", {
    method,
    headers: token
      ? { Authorization: "Bearer " + token }
      : { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
    signal,
  });
  if (!res.ok) throw res.status;
  return res.json();
}
function Refund({ code, cancelled }: { code: string; cancelled?: boolean }) {
  return (
    <p>
      {cancelled
        ? "Jeśli zlecenie było opłacone, zwrócimy całą kwotę w ciągu 14 dni."
        : "Żadna apteka nie odebrała, więc zwrócimy całą kwotę w ciągu 14 dni."}{" "}
      Jeśli zwrot nie dotrze, napisz na <a href="mailto:kontakt@highscanner.pl">kontakt@highscanner.pl</a>{" "}
      i podaj kod {code}.
    </p>
  );
}
export default function Premium({
  demo,
  blikPhone,
  terms,
}: {
  demo: boolean;
  terms: string;
  blikPhone?: string;
}) {
  const [scene, setScene] = useState("Start"),
    [prefill, setPrefill] = useState(new URLSearchParams()),
    [token, setToken] = useState("");
  const [order, setOrder] = useState<Order>(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [check, setCheck] = useState(0),
    [checked, setChecked] = useState(false),
    [copied, setCopied] = useState(""),
    [reserve, setReserve] = useState(false);
  const finished =
    order?.status === "zakonczone" || order?.status === "anulowane";
  useEffect(() => {
    function read() {
      const p = new URLSearchParams(location.hash.slice(1));
      const s = p.get("strain")
        ? "Formularz"
        : demo
          ? p.get("demo") || "Start"
          : "Start";
      setPrefill(p);
      setToken(demo ? "" : p.get("token") || "");
      setScene(s);
      setOrder(demo && scenes.slice(2, 17).includes(s) ? sample(s) : undefined);
      setError(
        s === "Błędny link" || p.get("token") === ""
          ? errorText(400, true)
          : ["404", "502", "429"].includes(s)
            ? errorText(+s)
            : "",
      );
    }
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, [demo]);
  useEffect(() => {
    if (!token || finished || busy) return;
    let timer: number, controller: AbortController;
    async function refresh() {
      clearTimeout(timer);
      controller?.abort();
      if (document.hidden) return;
      const current = new AbortController();
      controller = current;
      let delay = 60000;
      try {
        const data = await request("GET", token, undefined, current.signal);
        if (current.signal.aborted) return;
        setOrder(data);
        if (check) setChecked(true);
        setError("");
        delay = data.calling
          ? 15000
          : data.status === "oplacone" && !data.next_call_from
            ? 30000
            : 90000;
      } catch (e) {
        if (current.signal.aborted) return;
        setError(errorText(Number(e), true));
        if (e === 404 || e === 400) return;
      }
      timer = window.setTimeout(refresh, delay);
    }
    refresh();
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearTimeout(timer);
      controller?.abort();
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [token, finished, busy, check]);
  function go(s: string) {
    setScene(s);
    setOrder(demo && scenes.slice(2, 17).includes(s) ? sample(s) : undefined);
    setCopied("");
    setChecked(false);
    setReserve(false);
    setError(
      s === "Błędny link"
        ? errorText(400, true)
        : ["404", "502", "429"].includes(s)
          ? errorText(+s)
          : "",
    );
    window.scrollTo(0, 0);
    requestAnimationFrame(() => document.querySelector("main")?.focus({ preventScroll: true }));
  }
  return (
    <div className="premium">
      <header>
        <Link href="/" prefetch={false}>
          HighScanner<span>.pl</span>
        </Link>
        <a href="/szukaj">Wyszukiwarka →</a>
      </header>
      {demo && (
        <aside>
          Dane przykładowe
          <select
            aria-label="Scenariusz"
            value={scene}
            onChange={(e) => go(e.target.value)}
          >
            {scenes.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </aside>
      )}
      <main tabIndex={-1}>
        {error && <p role="alert">{error}</p>}
        {order ? (
          <div className={"gridP order " + order.status}>
            <div>
              <small>
                Premium ·{" "}
                {order.status === "nowe"
                  ? "Płatność"
                  : order.status === "anulowane"
                    ? "Anulowane"
                    : finished
                      ? "Zakończone"
                      : "Opłacone"}
              </small>
              <h1>
                {order.status === "anulowane"
                  ? "Zlecenie anulowane"
                  : order.status === "nowe"
                    ? "Przelew BLIK na telefon"
                    : order.strain}
              </h1>
              <p>
                {order.status === "nowe" && order.strain + " · "}
                {order.city} · {order.grams} g
              </p>
              {!demo && (
                <p>
                  Zachowaj ten prywatny link. Każdy, kto go ma, może zobaczyć
                  zlecenie.
                </p>
              )}
              <button
                className="cancel"
                onClick={() => {
                  const text = [
                    "POTWIERDZENIE UMOWY: HighScanner Premium",
                    `Kod zlecenia: ${order.pay_code}`,
                    ...(order.created_at
                      ? [`Zawarto: ${new Date(order.created_at).toLocaleString("pl-PL", { timeZone: "Europe/Warsaw" })}`]
                      : []),
                    `Zamówienie: telefony do najwyżej 5 aptek, ${order.strain}, ${order.city}, ${order.grams} g${order.reserve ? ", z prośbą o odłożenie" : ""}`,
                    `Cena: ${money(order.price_pln)}`,
                    "Oświadczenia: akceptacja regulaminu, zgoda na przetwarzanie danych o leku i telefony do aptek, żądanie rozpoczęcia usługi przed upływem 14 dni oraz przyjęcie do wiadomości utraty prawa odstąpienia po jej pełnym wykonaniu.",
                    "",
                    terms,
                  ].join("\n");
                  const a = document.createElement("a");
                  a.href = URL.createObjectURL(
                    new Blob(["\ufeff" + text], { type: "text/plain;charset=utf-8" }),
                  );
                  a.download = `HighScanner-${order.pay_code}.txt`;
                  a.click();
                  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
                }}
              >
                Pobierz potwierdzenie i regulamin
              </button>
              {!finished && (
                <button
                  className="cancel"
                  disabled={busy}
                  onClick={async () => {
                    if (
                      !confirm(
                        order.status === "oplacone"
                          ? order.calls.length || order.calling
                            ? `Anulować zlecenie? Zaczęliśmy już dzwonić. Potrącimy ${money(fee / 5)} za każdą rozmowę, którą apteka odebrała, a resztę zwrócimy.`
                            : "Anulować zlecenie? Zwrócimy całą kwotę, jeśli nie zaczęliśmy dzwonić."
                          : "Anulować zlecenie?",
                      )
                    )
                      return;
                    setBusy(true);
                    try {
                      const status = demo
                        ? "anulowane"
                        : (await request("DELETE", token)).status;
                      // Zlecenie mogło się zakończyć przed anulowaniem: wtedy pobierz jego wynik.
                      setOrder(
                        status === "anulowane"
                          ? { ...order, status }
                          : await request("GET", token),
                      );
                      setError("");
                    } catch (e) {
                      setError(errorText(Number(e), true));
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  Anuluj zlecenie
                </button>
              )}
            </div>
            {order.status === "nowe" ? (
              <section className="panel">
                <small>Do zapłaty</small>
                <h2 className="amount">{money(order.price_pln)}</h2>
                {blikPhone || demo ? (
                  <>
                    <p>
                      W aplikacji banku wybierz przelew BLIK na telefon. Wpłać
                      dokładnie tę kwotę, a w tytule wpisz tylko kod zlecenia.
                      Nie podawaj nazwy leku ani kodu BLIK.
                    </p>
                    <dl className="pay">
                      {[
                        ["Kwota", money(order.price_pln), Number(order.price_pln).toFixed(2).replace(".", ",")],
                        ["Numer odbiorcy", blikPhone || "Numer przykładowy", blikPhone || ""],
                        ["Tytuł przelewu", order.pay_code, order.pay_code],
                      ].map(([name, shown, value]) => (
                        <div key={name}>
                          <dt>{name}</dt>
                          <dd>{shown}</dd>
                          {value && (
                            <button
                              aria-label={"Kopiuj: " + name}
                              onClick={async () => {
                                try {
                                  await navigator.clipboard.writeText(value);
                                  setCopied(name);
                                } catch {
                                  setError("Zaznacz i skopiuj ręcznie.");
                                }
                              }}
                            >
                              {copied === name ? "Skopiowano" : "Kopiuj"}
                            </button>
                          )}
                        </div>
                      ))}
                    </dl>
                  </>
                ) : (
                  <p role="alert">Płatność jeszcze nieczynna. Nie rób przelewu.</p>
                )}
                <p>
                  Wpłaty sprawdzamy kilka razy dziennie. Telefony mogą ruszyć po
                  kilku godzinach. Status odświeża się automatycznie.
                </p>
                <button
                  className="cancel"
                  onClick={() => {
                    if (demo) {
                      go("Trasa");
                      setOrder({
                        ...sample("Trasa"),
                        strain: order.strain,
                        city: order.city,
                        grams: order.grams,
                      });
                    } else {
                      setChecked(false);
                      setCheck((n) => n + 1);
                    }
                  }}
                >
                  Sprawdź status wpłaty
                </button>
                <p role="status">
                  {checked && !error && "Jeszcze nie potwierdziliśmy wpłaty."}
                </p>
              </section>
            ) : order.status === "anulowane" ? (
              <section className="panel">
                <h2>Nie będzie kolejnych telefonów.</h2>
                {order.calls.some((c) => c.answered) ? (
                  <p>
                    Jeśli zlecenie było opłacone, potrącimy {money(fee / 5)} za
                    każdą odebraną rozmowę, a resztę zwrócimy w ciągu 14 dni.
                    Pytania? <a href="mailto:kontakt@highscanner.pl">kontakt@highscanner.pl</a>,
                    kod {order.pay_code}.
                  </p>
                ) : (
                  <Refund code={order.pay_code} cancelled />
                )}
                <a href="/szukaj">Wróć do wyszukiwarki →</a>
              </section>
            ) : (
              <RouteView o={order}>
                {order.status === "zakonczone" &&
                  order.calls.every((c) => !c.answered) && (
                    <Refund code={order.pay_code} />
                  )}
              </RouteView>
            )}
          </div>
        ) : token ? (
          <p role="status">{!error && "Pobieramy zlecenie…"}</p>
        ) : scene === "Formularz" ? (
          <div className="gridP">
            <div>
              <small>HighScanner Premium</small>
              <h1>O co zapytać apteki?</h1>
              <p>Do 5 aptek · {money(fee)}</p>
              <p>Nie wpisuj PESEL-u ani kodu recepty.</p>
            </div>
            <form
              autoComplete="off"
              className="panel"
              onSubmit={async (e) => {
                e.preventDefault();
                if (busy) return;
                const f = new FormData(e.currentTarget);
                const val = (k: string) => String(f.get(k) || "").trim();
                const data = {
                  strain: val("strain"),
                  city: val("city"),
                  grams: +val("grams"),
                  max_price: +val("max_price") || undefined,
                  reserve,
                  reserve_name: val("reserve_name") || undefined,
                  contact: val("contact") || undefined,
                  has_prescription: f.has("rx"),
                  consent: f.has("consent"),
                  recording_consent: f.has("recording"),
                };
                if (
                  !data.strain ||
                  !data.city ||
                  (reserve && !/\p{L}/u.test(data.reserve_name || ""))
                ) {
                  setError(errorText(400));
                  return;
                }
                setBusy(true);
                setError("");
                try {
                  if (demo) {
                    go("Płatność");
                    setOrder({
                      ...sample("Płatność"),
                      strain: data.strain,
                      city: data.city,
                      grams: data.grams,
                      reserve,
                    });
                    return;
                  }
                  const result = await request("POST", "", data);
                  setOrder({
                    strain: data.strain,
                    city: data.city,
                    grams: data.grams,
                    reserve,
                    created_at: new Date().toISOString(),
                    ...result,
                    calls: [],
                    max_calls: 5,
                  });
                  setToken(result.token);
                  history.replaceState(
                    null,
                    "",
                    "/premium#token=" + encodeURIComponent(result.token),
                  );
                  window.scrollTo(0, 0);
                } catch (e) {
                  setError(errorText(Number(e)));
                } finally {
                  setBusy(false);
                }
              }}
            >
              <label>
                Odmiana
                <input
                  name="strain"
                  minLength={2}
                  maxLength={100}
                  defaultValue={prefill.get("strain") || ""}
                  required
                />
              </label>
              <label>
                Miasto
                <input
                  name="city"
                  minLength={2}
                  maxLength={80}
                  defaultValue={prefill.get("city") || ""}
                  required
                />
              </label>
              <div className="pair">
                <label>
                  Ilość (g)
                  <input
                    name="grams"
                    type="number"
                    min="1"
                    max="100"
                    required
                    defaultValue="10"
                  />
                </label>
                <label>
                  Limit (zł/g)
                  <input
                    name="max_price"
                    max="500"
                    type="number"
                    min=".01"
                    step=".01"
                    placeholder="Opcjonalnie"
                  />
                </label>
              </div>
              <label>
                <input
                  type="checkbox"
                  role="switch"
                  checked={reserve}
                  onChange={(e) => setReserve(e.target.checked)}
                />
                Poproś o odłożenie w jednej aptece
              </label>
              {reserve && (
                <label>
                  Imię lub hasło
                  <input
                    name="reserve_name"
                    required
                    maxLength={30}
                    pattern="\p{L}+(?:[ \-]\p{L}+)*"
                  />
                  Tylko litery, spacje i myślniki. Do 30 znaków.
                </label>
              )}
              <label>
                Kontakt (opcjonalnie)
                <input name="contact" maxLength={120} />
              </label>
              <label>
                <input type="checkbox" name="rx" required />
                Mam ukończone 18 lat i ważną receptę na ten lek.
              </label>
              <label>
                <input type="checkbox" name="consent" required />
                <span>
                  Zgadzam się, żeby HighScanner przetwarzał dane o moim leku i
                  zadzwonił do aptek w moim imieniu, podając im nazwę leku,
                  ilość oraz imię lub hasło. Zgodę mogę wycofać w każdej chwili.
                </span>
              </label>
              <label>
                <input type="checkbox" name="recording" />
                <span>
                  Nieobowiązkowo: zgadzam się na zachowanie nagrań rozmów z
                  aptekami w mojej sprawie, żeby ulepszać bota. Słychać w nich nazwę leku
                  oraz imię lub hasło. Nagrania usuwamy po 30 dniach.
                </span>
              </label>
              <label>
                <input type="checkbox" name="start" required />
                <span>
                  Chcę, żeby telefony ruszyły przed upływem 14 dni na
                  odstąpienie od umowy. Wiem, że po wykonaniu całej usługi
                  stracę prawo do odstąpienia.
                </span>
              </label>
              <label>
                <input type="checkbox" name="terms" required />
                <span>
                  Akceptuję{" "}
                  <a href="/regulamin-premium" target="_blank">
                    regulamin
                  </a>
                  . Są w nim też zasady przetwarzania danych.
                </span>
              </label>
              <button className="cta" disabled={busy}>
                Zamawiam z obowiązkiem zapłaty · {money(fee)}
              </button>
            </form>
          </div>
        ) : (
          <>
            <div className="gridP">
              <div>
                <small>HighScanner Premium</small>
                <h1>
                  Jeden formularz.
                  <br />
                  <span>Do pięciu aptek.</span>
                </h1>
                <p>
                  Bot zadzwoni za Ciebie i zapyta o dostępność oraz cenę leku.
                  Jeśli chcesz, poprosi też o odłożenie w jednej aptece.
                </p>
                <button className="cta" onClick={() => go("Formularz")}>
                  Zleć telefony · {money(fee)} →
                </button>
                <p>
                  Płacisz za telefony. W dodatku dostajesz 30 dni wglądu w ceny
                  i dostępność z innych rozmów z aptekami. Wyszukiwarka cen
                  pozostaje darmowa.
                </p>
              </div>
              <RouteView o={sample("Odłożone")} example />
            </div>
            <section className="steps">
              {[
                "Wpisujesz odmianę i miasto",
                "Robisz przelew BLIK na telefon",
                "Bot przedstawia się jako automat i pyta apteki",
                "Czytasz wyniki pod prywatnym linkiem",
              ].map((t, i) => (
                <div key={t}>
                  <small>0{i + 1}</small>
                  <h3>{t}</h3>
                </div>
              ))}
            </section>
            <h2>Częste pytania</h2>
            <details open>
              <summary>Czy lek będzie na mnie czekał?</summary>Nie gwarantujemy
              dostępności ani odłożenia. Jeśli apteka poprosi o dane recepty,
              musisz zadzwonić samodzielnie.
            </details>
            <details>
              <summary>Kiedy bot dzwoni?</summary>Od poniedziałku do piątku
              9–18, w sobotę 9–13. W niedzielę nie dzwonimy. Nie możemy podać
              godziny wyniku.
            </details>
            <details>
              <summary>Kiedy dostanę zwrot?</summary>Całą kwotę zwracamy, gdy
              zlecenie zostanie anulowane przed pierwszym telefonem albo gdy
              żadna apteka nie odbierze. Gdy anulujesz w trakcie dzwonienia,
              potrącamy {money(fee / 5)} za każdą odebraną rozmowę. Jeśli apteki odbiorą, ale nie będą
              miały leku, zwrotu nie ma, bo telefony zostały wykonane.{" "}
              <a href="/regulamin-premium">Regulamin</a>
            </details>
          </>
        )}
      </main>
    </div>
  );
}
