"use client";

import Traduit from "@/components/Traduit";
import { useEffect, useState } from "react";
import Link from "next/link";
import { getParametres } from "@/lib/store";
import { ParametresSite } from "@/types";
import { useHotelsVisibles } from "@/components/ReglagesSite";
import { useLanguage } from "@/lib/LanguageContext";

export default function Footer() {
  const [parametres, setParametres] = useState<ParametresSite | null>(null);
  const hotelsVisibles = useHotelsVisibles();
  const { t } = useLanguage();

  useEffect(() => {
    async function charger() {
      const p = await getParametres();
      setParametres(p);
    }
    charger();
  }, []);

  if (!parametres) return null;

  return (
    <footer className="pied-theme relative z-10 px-6 py-10">
      <div className="mx-auto grid max-w-6xl grid-cols-1 gap-8 sm:grid-cols-3">
        <div>
          <h3 className="mb-3 text-lg font-bold">{parametres.nomSite}</h3>
          <p className="text-sm"><Traduit texte={parametres.texteAPropos} /></p>
        </div>

        <div>
          <h3 className="mb-3 text-lg font-bold">{t("footer_contact")}</h3>
          <p className="text-sm">{parametres.adresse}</p>
          <p className="text-sm">{parametres.email}</p>
          <p className="text-sm">{parametres.telephone}</p>
          <a href={"https://wa.me/" + parametres.whatsapp} target="_blank" className="mt-2 inline-block rounded-lg bg-green-600 px-4 py-2 text-sm font-semibold text-white hover:bg-green-700">WhatsApp</a>
        </div>

        <div>
          <h3 className="mb-3 text-lg font-bold">{t("footer_liens")}</h3>
          <div className="flex flex-col gap-2 text-sm">
            <Link href="/maisons" className="opacity-90 hover:underline hover:opacity-100">{t("accueil_maisons")}</Link>
            {hotelsVisibles && <Link href="/hotels" className="opacity-90 hover:underline hover:opacity-100">{t("accueil_hotels")}</Link>}
            <Link href="/salles" className="opacity-90 hover:underline hover:opacity-100">{t("accueil_salles")}</Link>
            <Link href="/recherche" className="opacity-90 hover:underline hover:opacity-100">{t("nav_recherche")}</Link>
            <Link href="/contact" className="opacity-90 hover:underline hover:opacity-100">{t("footer_nous_contacter")}</Link>
          </div>
        </div>
      </div>

      <p className="mt-8 text-center text-xs opacity-70">© {new Date().getFullYear()} {parametres.nomSite}. {t("footer_droits")}</p>
    </footer>
  );
}