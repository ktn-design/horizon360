"use client";

import Link from "next/link";
import { useLanguage } from "@/lib/LanguageContext";

export default function PageIntrouvable() {
  const { t } = useLanguage();
  return (
    <main className="flex min-h-[60vh] items-center justify-center px-4 py-16">
      <div className="w-full max-w-md rounded-2xl bg-white p-8 text-center text-slate-900 shadow-sm ring-1 ring-slate-200">
        <p className="text-4xl" aria-hidden="true">🧭</p>
        <h1 className="mt-3 text-2xl font-bold">{t("introuvable_titre")}</h1>
        <p className="mt-2 text-slate-600">{t("introuvable_texte")}</p>
        <Link href="/" className="mt-6 inline-block rounded-lg bg-slate-900 px-5 py-2.5 font-semibold text-white hover:bg-slate-700">
          {t("err_accueil")}
        </Link>
      </div>
    </main>
  );
}
