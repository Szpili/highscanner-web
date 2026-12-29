import { connection } from "next/server";
import { notFound } from "next/navigation";
import { premiumMode } from "./config";
import Premium from "./premium";
import "./premium.css";

export const metadata = {
  title: "Premium · Telefon do aptek",
  robots: { index: false, follow: false },
  referrer: "no-referrer" as const,
};
export default async function Page() {
  await connection();
  const mode = premiumMode();
  if (mode === "off") notFound();
  return (
    <Premium
      demo={mode === "demo"}
      blikPhone={mode === "live" ? process.env.PREMIUM_BLIK_PHONE?.trim() : ""}
    />
  );
}
