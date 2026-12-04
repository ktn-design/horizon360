"use client";

import { useState } from "react";
import Link from "next/link";
import { useLanguage } from "@/lib/LanguageContext";
import { useAuth } from "@/lib/AuthContext";
import ModalConnexion from "./ModalConnexion";
import BoutonNotifications from "./BoutonNotifications";
import { EmblemeTheme } from "./DecorationsTheme";
import { useHotelsVisibles } from "@/components/ReglagesSite";
import { useNonLusClient } from "@/lib/espaceClient";

export default function Navbar() {
  const { langue, changerLangue, t } = useLanguage();
  const { user, deconnexion } = useAuth();
  const [afficherConnexion, setAfficherConnexion] = useState(false);
  const nonLus = useNonLusClient(user);
  const hotelsVisibles = useHotelsVisibles();

  return (
    <nav className="nav-theme relative z-20 flex flex-wrap items-center justify-between gap-4 px-6 py-4 shadow-sm">
      <Link href="/" className="flex items-center gap-2 text-xl font-bold tracking-tight">
        {t("accueil_titre")}
        <EmblemeTheme />
      </Link>
      <div className="flex flex-wrap items-center gap-6 text-sm">
        <Link href="/maisons" className="font-medium opacity-90 transition hover:opacity-100 hover:underline underline-offset-4">{t("accueil_maisons")}</Link>
        {hotelsVisibles && <Link href="/hotels" className="font-medium opacity-90 transition hover:opacity-100 hover:underline underline-offset-4">{t("accueil_hotels")}</Link>}
        <Link href="/salles" className="font-medium opacity-90 transition hover:opacity-100 hover:underline underline-offset-4">{t("accueil_salles")}</Link>
        <Link href="/societes" className="font-medium opacity-90 transition hover:opacity-100 hover:underline underline-offset-4">{t("nav_partenaires")}</Link>
        <Link href="/recherche" className="font-medium opacity-90 transition hover:opacity-100 hover:underline underline-offset-4">{t("nav_recherche")}</Link>
        <Link href="/contact" className="font-medium opacity-90 transition hover:opacity-100 hover:underline underline-offset-4">{t("nav_contact")}</Link>

        {user ? (
          <>
            <Link
              href={nonLus > 0 ? "/mon-compte?onglet=messages" : "/mon-compte"}
              className="flex items-center gap-2 font-medium opacity-90 transition hover:opacity-100 hover:underline underline-offset-4"
              aria-label={nonLus > 0 ? t("nav_mon_compte") + " (" + nonLus + ")" : undefined}
            >
              {t("nav_mon_compte")}
              {nonLus > 0 && <span className="rounded-full bg-rose-500 px-2 py-0.5 text-xs font-bold text-white">{nonLus}</span>}
            </Link>
            <button onClick={deconnexion} className="rounded-lg border border-current/25 px-3 py-1 text-xs transition hover:bg-current/10">
              {t("nav_deconnexion")}
            </button>
          </>
        ) : (
          <button onClick={() => setAfficherConnexion(true)} className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-blue-700">
            {t("nav_se_connecter")}
          </button>
        )}

        <BoutonNotifications />

        <div className="flex overflow-hidden rounded-lg border border-current/25">
          <button
            onClick={() => changerLangue("fr")}
            className={langue === "fr" ? "bg-blue-600 px-3 py-1 text-xs font-semibold text-white" : "px-3 py-1 text-xs transition hover:bg-current/10"}
          >
            FR
          </button>
          <button
            onClick={() => changerLangue("en")}
            className={langue === "en" ? "bg-blue-600 px-3 py-1 text-xs font-semibold text-white" : "px-3 py-1 text-xs transition hover:bg-current/10"}
          >
            EN
          </button>
        </div>
      </div>

      {afficherConnexion && <ModalConnexion onFerme={() => setAfficherConnexion(false)} />}
    </nav>
  );
}