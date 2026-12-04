"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useLanguage } from "@/lib/LanguageContext";
import { estErreurChargement, rechargerUneFois } from "@/lib/erreurChargement";

// Erreur dans une page : au lieu de l'ecran blanc « Application error », un message clair
// avec un bouton Reessayer. Si l'erreur vient d'une mise a jour du site, recharge tout seul.
export default function Erreur({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const { t } = useLanguage();
  const [miseAJour] = useState(() => estErreurChargement(error));

  useEffect(() => {
    console.error(error);
    if (miseAJour) rechargerUneFois();
  }, [error, miseAJour]);

  return (
    <main className="flex min-h-[60vh] items-center justify-center px-4 py-16">
      <div className="w-full max-w-md rounded-2xl bg-white p-8 text-center text-slate-900 shadow-sm ring-1 ring-slate-200">
        <p className="text-4xl" aria-hidden="true">
          {miseAJour ? "🔄" : "😕"}
        </p>
        <h1 className="mt-3 text-2xl font-bold">{t("err_titre")}</h1>
        <p className="mt-2 text-slate-600">{miseAJour ? t("err_maj") : t("err_texte")}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={() => (miseAJour ? window.location.reload() : reset())}
            className="rounded-lg bg-slate-900 px-5 py-2.5 font-semibold text-white hover:bg-slate-700"
          >
            {t("err_reessayer")}
          </button>
          <Link href="/" className="rounded-lg bg-slate-100 px-5 py-2.5 font-semibold text-slate-800 hover:bg-slate-200">
            {t("err_accueil")}
          </Link>
        </div>
      </div>
    </main>
  );
}
