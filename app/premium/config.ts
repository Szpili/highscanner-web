export function premiumMode() {
  if (process.env.PREMIUM_UI_ENABLED !== "1") return "off";
  if (process.env.PREMIUM_DEMO === "1")
    return process.env.VERCEL_ENV === "preview" ||
      (!process.env.VERCEL && process.env.NODE_ENV === "development")
      ? "demo"
      : "off";
  return "live";
}
export const fee = 9.99;
