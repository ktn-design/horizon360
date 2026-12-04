"use client";

import FondDefilant from "@/components/FondDefilant";
import { useState } from "react";
import Link from "next/link";
import { Salle, TypeEvenement } from "@/types";
import { useLanguage } from "@/lib/LanguageContext";
import ReservationSalle from "@/components/ReservationSalle";
import AssistantDeco from "@/components/AssistantDeco";
import VisionneuseMaquette3D from "@/components/VisionneuseMaquette3D";
import { useEnregistrerVisite } from "@/lib/useEnregistrerVisite";
import { imageOptimisee } from "@/lib/imageOptimisee";
import BoutonFavori from "@/components/BoutonFavori";
import { ListeEquipements } from "@/components/Equipements";

// La salle arrive deja chargee du serveur (app/salles/[id]/page.tsx) : affichage immediat.
export default function SalleDetailClient({ salle }: { salle: Salle }) {
  const { t, langue } = useLanguage();
  useEnregistrerVisite("salle_detail");

  const labelsEvenements: Record<string, string> = {
    mariage: t("evenement_mariage"),
    anniversaire: t("evenement_anniversaire"),
    bal: t("evenement_bal"),
    deuil: t("evenement_deuil"),
    fete: t("evenement_fete"),
    conference: t("evenement_conference"),
    polyvalente: t("evenement_polyvalente"),
  };

  const [photoActive, setPhotoActive] = useState(0);

  const contexteIA = salle.titre + ", capacite " + salle.capacite + " personnes, " + salle.superficie + " m2, " + salle.description;

  return (
    <main className="relative isolate min-h-screen page-theme px-4 py-10">
      <FondDefilant page="fiches" voile="fort" />
      <Link href="/salles" className="mb-6 inline-block text-slate-500 hover:text-slate-900">
        {t("fiche_retour_salles")}
      </Link>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <div className="mb-3 aspect-video overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-slate-200 text-slate-900">
            {salle.photos.length > 0 ? (
              <img src={imageOptimisee(salle.photos[photoActive], 1200)} alt={salle.titre} className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full items-center justify-center text-slate-500">{t("aucune_photo")}</div>
            )}
          </div>

          {salle.photos.length > 1 && (
            <div className="flex gap-2">
              {salle.photos.map((photo, i) => (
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

          {salle.visiteVirtuelle && (
            <Link href={"/salles/" + salle.id + "/visite"} className="mt-5 block w-full rounded-xl bg-blue-600 py-4 text-center text-lg font-semibold hover:bg-blue-700 text-white">
              {t("fiche_visite_virtuelle")}
            </Link>
          )}

          {salle.maquette3dUrl && <VisionneuseMaquette3D url={salle.maquette3dUrl} titre={salle.titre} />}

          <div className="mt-8 flex flex-wrap items-start justify-between gap-3">
            <h1 className="text-3xl font-bold">{salle.titre}</h1>
            <BoutonFavori typeBien="salle" bienId={salle.id} />
          </div>
          <p className="mt-1 text-slate-600">
            {salle.localisation.quartier ? salle.localisation.quartier + ", " : ""}
            {salle.localisation.ville}, {salle.localisation.province}, {salle.localisation.pays}
          </p>

          <p className="mt-4 text-2xl font-bold text-emerald-600">
            {salle.prix.toLocaleString("fr-CA")} $
          </p>

          <p className="mt-6 leading-relaxed text-slate-600">{salle.description}</p>

          <h2 className="mt-8 mb-3 text-lg font-semibold">{t("fiche_evenements_acceptes")}</h2>
          <div className="flex flex-wrap gap-2">
            {salle.evenementsAcceptes.map((ev) => (
              <span key={ev} className="rounded-full bg-blue-600 px-3 py-1 text-sm text-white">
                {labelsEvenements[ev] || ev}
              </span>
            ))}
          </div>

          <h2 className="mt-8 mb-3 text-lg font-semibold">{t("fiche_caracteristiques")}</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Caracteristique label={t("fiche_capacite")} valeur={salle.capacite + " " + t("salles_personnes")} />
            <Caracteristique label={t("fiche_superficie")} valeur={salle.superficie + " m2"} />
            {salle.parking && <Badge label={t("fiche_parking")} />}
            {salle.climatisation && <Badge label={t("fiche_climatisation")} />}
            {salle.sonorisation && <Badge label="Sonorisation" />}
            {salle.eclairageEvenementiel && <Badge label="Eclairage evenementiel" />}
            {salle.cuisine && <Badge label="Cuisine" />}
            {salle.wifi && <Badge label={t("hotels_wifi")} />}
          </div>

          <ListeEquipements
            ids={salle.equipements}
            nourriture={salle.nourriture ?? undefined}
            boissons={salle.boissons ?? undefined}
            langue={langue}
            titre={t("fiche_equipements")}
            libelles={{ nourriture: t("fiche_nourriture"), boissons: t("fiche_boissons") }}
          />

          <div className="mt-8">
            <ReservationSalle salleId={salle.id} />
          </div>
        </div>

        <div className="h-fit rounded-xl bg-white shadow-sm ring-1 ring-slate-200 p-6 text-slate-900">
          <p className="mb-1 text-sm text-slate-500">{t("fiche_statut")}</p>
          <p className="mb-5 font-semibold capitalize">{salle.statut}</p>

          <a href={"https://wa.me/" + salle.contact.whatsapp} target="_blank" className="mb-3 block w-full rounded-lg bg-green-600 py-3 text-center font-semibold hover:bg-green-700 text-white">
            {t("fiche_whatsapp")}
          </a>
          <a href={"tel:" + salle.contact.telephone} className="mb-3 block w-full rounded-lg bg-blue-600 py-3 text-center font-semibold hover:bg-blue-700 text-white">
            {t("fiche_appeler")}
          </a>
          <Link href={"/contact?type=salle&bien=" + salle.id} className="block w-full rounded-lg bg-slate-100 py-3 text-center font-semibold hover:bg-slate-300">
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