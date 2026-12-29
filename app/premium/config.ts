export function premiumMode() {
  if (process.env.PREMIUM_UI_ENABLED !== "1") return "off";
  if (process.env.PREMIUM_DEMO === "1")
    return process.env.VERCEL_ENV === "preview" ||
      (!process.env.VERCEL && process.env.NODE_ENV === "development")
      ? "demo"
      : "off";
  return "live";
}
// Cena dla pacjenta, brutto: 9,99 zł netto + 23% VAT. Musi się zgadzać z ceną w backendzie.
export const fee = 12.29;
// Ten sam numer co w „Wesprzyj" na stronie głównej. Pusta zmienna = „Płatność jeszcze nieczynna".
export const blikPhone = () => (process.env.PREMIUM_BLIK_PHONE ?? "606 493 220").trim();
