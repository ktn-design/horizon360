"use client";

import { useState } from "react";
import Link from "next/link";
import { useLanguage } from "@/lib/LanguageContext";
import { useAuth } from "@/lib/AuthContext";
import ModalConnexion from "./ModalConnexion";
import { HOTELS_VISIBLES } from "@/lib/fonctionnalites";
import { useNonLusClient } from "@/lib/espaceClient";

export default function Navbar() {
  const { langue, changerLangue, t } = useLanguage();
  const { user, deconnexion } = useAuth();
  const [afficherConnexion, setAfficherConnexion] = useState(false);
  const nonLus = useNonLusClient(user);

  return (
    <nav className="flex flex-wrap items-center justify-between gap-4 bg-slate-950 px-6 py-4 text-white">
      <Link href="/" className="text-xl font-bold">
        {t("accueil_titre")}
      </Link>
      <div className="flex flex-wrap items-center gap-6 text-sm">
        <Link href="/maisons" className="hover:text-blue-400">{t("accueil_maisons")}</Link>
        {HOTELS_VISIBLES && <Link href="/hotels" className="hover:text-blue-400">{t("accueil_hotels")}</Link>}
        <Link href="/salles" className="hover:text-blue-400">{t("accueil_salles")}</Link>
        <Link href="/societes" className="hover:text-blue-400">{t("nav_partenaires")}</Link>
        <Link href="/recherche" className="hover:text-blue-400">{t("nav_recherche")}</Link>
        <Link href="/contact" className="hover:text-blue-400">{t("nav_contact")}</Link>

        {user ? (
          <>
            <Link
              href={nonLus > 0 ? "/mon-compte?onglet=messages" : "/mon-compte"}
              className="flex items-center gap-2 hover:text-blue-400"
              aria-label={nonLus > 0 ? t("nav_mon_compte") + " (" + nonLus + ")" : undefined}
            >
              {t("nav_mon_compte")}
              {nonLus > 0 && <span className="rounded-full bg-rose-500 px-2 py-0.5 text-xs font-bold text-white">{nonLus}</span>}
            </Link>
            <button onClick={deconnexion} className="rounded-lg bg-slate-800 px-3 py-1 text-xs hover:bg-slate-700">
              Deconnexion
            </button>
          </>
        ) : (
          <button onClick={() => setAfficherConnexion(true)} className="rounded-lg bg-blue-600 px-3 py-1 text-xs hover:bg-blue-700">
            Se connecter
          </button>
        )}

        <div className="flex overflow-hidden rounded-lg border border-slate-700">
          <button
            onClick={() => changerLangue("fr")}
            className={langue === "fr" ? "bg-blue-600 px-3 py-1 text-xs font-semibold" : "bg-slate-800 px-3 py-1 text-xs hover:bg-slate-700"}
          >
            FR
          </button>
          <button
            onClick={() => changerLangue("en")}
            className={langue === "en" ? "bg-blue-600 px-3 py-1 text-xs font-semibold" : "bg-slate-800 px-3 py-1 text-xs hover:bg-slate-700"}
          >
            EN
          </button>
        </div>
      </div>

      {afficherConnexion && <ModalConnexion onFerme={() => setAfficherConnexion(false)} />}
    </nav>
  );
}