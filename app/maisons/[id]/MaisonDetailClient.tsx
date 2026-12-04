"use client";

import FondDefilant from "@/components/FondDefilant";
import { useState } from "react";
import Link from "next/link";
import { Maison } from "@/types";
import { useLanguage } from "@/lib/LanguageContext";
import AssistantDeco from "@/components/AssistantDeco";
import VisionneuseMaquette3D from "@/components/VisionneuseMaquette3D";
import { useEnregistrerVisite } from "@/lib/useEnregistrerVisite";
import { imageOptimisee } from "@/lib/imageOptimisee";
import BoutonFavori from "@/components/BoutonFavori";
import { ListeEquipements } from "@/components/Equipements";

// La maison arrive deja chargee du serveur (app/maisons/[id]/page.tsx) : affichage immediat.
export default function MaisonDetailClient({ maison }: { maison: Maison }) {
  const { t, langue } = useLanguage();
  useEnregistrerVisite("maison_detail");
  const [photoActive, setPhotoActive] = useState(0);

  const contexteIA = maison.titre + ", " + maison.chambres + " chambres, " + maison.superficie + " m2, " + maison.description;

  return (
    <main className="relative isolate min-h-screen page-theme px-4 py-10">
      <FondDefilant page="fiches" voile="fort" />
      <Link href="/maisons" className="mb-6 inline-block text-slate-500 hover:text-slate-900">
        {t("fiche_retour_maisons")}
      </Link>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <div className="mb-3 aspect-video overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-slate-200 text-slate-900">
            {maison.photos.length > 0 ? (
              <img src={imageOptimisee(maison.photos[photoActive], 1200)} alt={maison.titre} className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full items-center justify-center text-slate-500">{t("aucune_photo")}</div>
            )}
          </div>

          {maison.photos.length > 1 && (
            <div className="flex gap-2">
              {maison.photos.map((photo, i) => (
                <button
                  key={i}
                  onClick={() => setPhotoActive(i)}
                  className={i === photoActive ? "h-16 w-24 overflow-hidden rounded-lg border-2 border-blue-500" : "h-16 w-24 overflow-hidden rounded-lg border-2 border-transparent"}
                >
                  <img src={imageOptimisee(photo, 256)} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}

          {maison.visiteVirtuelle && (
            <Link href={"/maisons/" + maison.id + "/visite"} className="mt-5 block w-full rounded-xl bg-blue-600 py-4 text-center text-lg font-semibold hover:bg-blue-700 text-white">
              {t("fiche_visite_virtuelle")}
            </Link>
          )}

          {maison.maquette3dUrl && <VisionneuseMaquette3D url={maison.maquette3dUrl} titre={maison.titre} />}

          <div className="mt-8 flex flex-wrap items-start justify-between gap-3">
            <h1 className="text-3xl font-bold">{maison.titre}</h1>
            <BoutonFavori typeBien="maison" bienId={maison.id} />
          </div>
          <p className="mt-1 text-slate-600">
            {maison.localisation.quartier ? maison.localisation.quartier + ", " : ""}
            {maison.localisation.ville}, {maison.localisation.province}, {maison.localisation.pays}
          </p>

          <p className="mt-4 text-2xl font-bold text-emerald-600">
            {maison.prix.toLocaleString("fr-CA")} $
            {maison.transaction === "location" && " " + t("fiche_mois")}
            {maison.transaction === "location_courte_duree" && " " + t("fiche_nuit")}
          </p>

          <p className="mt-6 leading-relaxed text-slate-600">{maison.description}</p>

          <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Caracteristique label={t("fiche_chambres")} valeur={maison.chambres} />
            <Caracteristique label={t("fiche_salles_bain")} valeur={maison.sallesDeBain} />
            <Caracteristique label={t("fiche_superficie")} valeur={maison.superficie + " m2"} />
            {maison.parking && <Badge label={t("fiche_parking")} />}
            {maison.piscine && <Badge label={t("hotels_piscine")} />}
            {maison.jardin && <Badge label={t("fiche_jardin")} />}
            {maison.meublee && <Badge label={t("fiche_meublee")} />}
            {maison.climatisation && <Badge label={t("fiche_climatisation")} />}
            {maison.internet && <Badge label={t("fiche_internet")} />}
          </div>

          <ListeEquipements ids={maison.equipements} langue={langue} titre={t("fiche_equipements")} />
        </div>

        <div className="h-fit rounded-xl bg-white shadow-sm ring-1 ring-slate-200 p-6 text-slate-900">
          <p className="mb-1 text-sm text-slate-500">{t("fiche_statut")}</p>
          <p className="mb-5 font-semibold capitalize">{maison.statut}</p>

          <a href={"https://wa.me/" + maison.contact.whatsapp} target="_blank" className="mb-3 block w-full rounded-lg bg-green-600 py-3 text-center font-semibold hover:bg-green-700 text-white">
            {t("fiche_whatsapp")}
          </a>
          <a href={"tel:" + maison.contact.telephone} className="mb-3 block w-full rounded-lg bg-blue-600 py-3 text-center font-semibold hover:bg-blue-700 text-white">
            {t("fiche_appeler")}
          </a>
          <Link href={"/contact?type=maison&bien=" + maison.id} className="block w-full rounded-lg bg-slate-100 py-3 text-center font-semibold hover:bg-slate-300">
            {t("fiche_contacter")}
          </Link>
        </div>
      </div>

      <AssistantDeco contexte={contexteIA} />
    </main>
  );
}

function Caracteristique({ label, valeur }: { label: string; valeur: string | number }) {
  return (
    <div className="rounded-lg bg-white shadow-sm ring-1 ring-slate-200 p-3 text-center text-slate-900">
      <p className="text-lg font-bold">{valeur}</p>
      <p className="text-xs text-slate-500">{label}</p>
    </div>
  );
}

function Badge({ label }: { label: string }) {
  return (
    <div className="flex items-center justify-center rounded-lg bg-white shadow-sm ring-1 ring-slate-200 p-3 text-center text-sm text-slate-900">
      OK {label}
    </div>
  );
}