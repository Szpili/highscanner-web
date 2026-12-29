export function premiumMode() {
  if (process.env.PREMIUM_UI_ENABLED !== "1") return "off";
  if (process.env.PREMIUM_DEMO === "1")
    return process.env.VERCEL_ENV === "preview" ||
      (!process.env.VERCEL && process.env.NODE_ENV === "development")
      ? "demo"
      : "off";
  // Bez danych usługodawcy regulamin jest niepełny, więc nie przyjmujemy zleceń.
  return process.env.PREMIUM_SELLER?.trim() ? "live" : "off";
}
// Imię i nazwisko (albo firma), adres i telefon. Tylko w zmiennej, bo repo jest publiczne.
export const seller = () =>
  process.env.PREMIUM_SELLER?.trim() ||
  "[imię i nazwisko, adres, telefon usługodawcy]";
// Cena końcowa dla pacjenta. Zmieniasz tylko tutaj i w backendzie, kwoty muszą się zgadzać.
export const fee = 13.37;
// Ten sam numer co w „Wesprzyj" na stronie głównej. Pusta zmienna = „Płatność jeszcze nieczynna".
export const blikPhone = () => (process.env.PREMIUM_BLIK_PHONE ?? "606 493 220").trim();
