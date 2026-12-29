import Link from "next/link";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { premiumMode, seller } from "../premium/config";
import { terms, termsVersion } from "../premium/regulamin";

export const metadata = {
  title: "Regulamin usługi Premium",
  robots: { index: false, follow: false },
};

export default async function Page() {
  await connection();
  if (premiumMode() === "off") notFound();
  return (
    <div className="flex flex-col flex-1">
      <header className="border-b border-zinc-200 dark:border-zinc-800">
        <div className="mx-auto max-w-3xl px-6 py-4 flex items-center justify-between">
          <Link href="/" className="font-semibold tracking-tight text-lg">
            HighScanner<span className="text-emerald-600">.pl</span>
          </Link>
          <a href="/premium" className="text-sm hover:underline">
            Premium
          </a>
        </div>
      </header>
      <main className="mx-auto w-full max-w-3xl px-6 py-12 sm:py-16">
        <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight">
          Regulamin usługi HighScanner Premium
        </h1>
        <p className="mt-3 text-sm text-zinc-600 dark:text-zinc-400">
          Wersja: {termsVersion}
        </p>
        {terms(seller()).map((s, i) => (
          <section key={s.title} className="mt-10">
            <h2 className="text-xl font-semibold tracking-tight">
              {i + 1}. {s.title}
            </h2>
            <ol className="mt-3 space-y-3 leading-relaxed text-zinc-700 dark:text-zinc-300">
              {s.items.map((t, j) => (
                <li key={j} className="flex gap-3">
                  <span className="w-9 shrink-0 tabular-nums text-zinc-500">
                    {i + 1}.{j + 1}
                  </span>
                  <span className="min-w-0 break-words">{t}</span>
                </li>
              ))}
            </ol>
          </section>
        ))}
      </main>
    </div>
  );
}
