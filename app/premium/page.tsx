import { connection } from "next/server";
import { notFound } from "next/navigation";
import { blikPhone, premiumMode, seller } from "./config";
import { termsText } from "./regulamin";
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
      terms={termsText(seller())}
      blikPhone={mode === "live" ? blikPhone() : ""}
    />
  );
}
