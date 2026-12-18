"use client";

import Link from "next/link";
import VisionneuseMaquette3D from "@/components/VisionneuseMaquette3D";
import { useLanguage } from "@/lib/LanguageContext";

export default function HologrammeClient({ src, titre }: { src: string; titre: string }) {
  const { t } = useLanguage();
  return (
    <main className="mx-auto max-w-4xl px-4 py-6">
      <h1 className="text-xl font-bold">{titre || t("maquette_ar")}</h1>
      {src ? (
        <>
          <p className="mt-2 rounded-lg bg-blue-50 px-3 py-2 text-sm text-blue-900 ring-1 ring-blue-200">{t("maquette_ar_consigne")}</p>
          <VisionneuseMaquette3D url={src} titre={titre} ouverteDirectement hauteur="min(75vh, 640px)" />
        </>
      ) : (
        <p className="mt-4">
          {t("maquette_erreur")}{" "}
          <Link href="/" className="font-semibold text-blue-600 underline">
            Horizon 360
          </Link>
        </p>
      )}
    </main>
  );
}
