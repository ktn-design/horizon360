"use client";

import { useLanguage } from "@/lib/LanguageContext";

// Ecran noir « Chargement... » des visites 360, dans la langue du visiteur.
export default function EcranChargement() {
  const { t } = useLanguage();
  return <main className="flex h-screen items-center justify-center bg-black text-white">{t("chargement")}</main>;
}
