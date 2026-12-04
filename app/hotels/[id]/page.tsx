"use client";

import FondDefilant from "@/components/FondDefilant";
import { use, useEffect, useState } from "react";
import { getHotelParId, getChambresParHotel, ChambreHotel, TypeLit } from "@/lib/store";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Hotel } from "@/types";
import { useLanguage } from "@/lib/LanguageContext";
import AssistantDeco from "@/components/AssistantDeco";
import { useEnregistrerVisite } from "@/lib/useEnregistrerVisite";
import { imageOptimisee } from "@/lib/imageOptimisee";
import BoutonFavori from "@/components/BoutonFavori";
import { ListeEquipements } from "@/components/Equipements";

export default function HotelDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { t, langue } = useLanguage();
  useEnregistrerVisite("hotel_detail");
  const [hotel, setHotel] = useState<Hotel | null>(null);
  const [chambres, setChambres] = useState<ChambreHotel[]>([]);
  const [photoActive, setPhotoActive] = useState(0);
  const [charge, setCharge] = useState(false);

  useEffect(() => {
    async function charger() {
      const [h, c] = await Promise.all([getHotelParId(id), getChambresParHotel(id)]);
      setHotel(h || null);
      setChambres(c);
      setCharge(true);
    }
    charger();
  }, [id]);

  if (charge && !hotel) return notFound();
  if (!charge || !hotel) return <main className="min-h-screen page-theme px-4 py-10">{t("chargement")}</main>;

  const contexteIA = hotel.titre + ", hotel " + hotel.etoiles + " etoiles, " + hotel.description;

  return (
    <main className="relative isolate min-h-screen page-theme px-4 py-10">
      <FondDefilant page="fiches" voile="fort" />
      <Link href="/hotels" className="mb-6 inline-block text-slate-500 hover:text-slate-900">
        {t("fiche_retour_hotels")}
      </Link>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <div className="mb-3 aspect-video overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-slate-200 text-slate-900">
            {hotel.photos.length > 0 ? (
              <img src={imageOptimisee(hotel.photos[photoActive], 1200)} alt={hotel.titre} className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full items-center justify-center text-slate-500">{t("aucune_photo")}</div>
            )}
          </div>

          {hotel.photos.length > 1 && (
            <div className="flex gap-2">
              {hotel.photos.map((photo, i) => (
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

          {hotel.visiteVirtuelle && (
            <Link href={"/hotels/" + hotel.id + "/visite"} className="mt-5 block w-full rounded-xl bg-blue-600 py-4 text-center text-lg font-semibold hover:bg-blue-700 text-white">
              {t("fiche_visite_virtuelle")}
            </Link>
          )}

          <div className="mt-8 flex flex-wrap items-start justify-between gap-3">
            <h1 className="text-3xl font-bold">{hotel.titre}</h1>
            <BoutonFavori typeBien="hotel" bienId={hotel.id} />
          </div>
          <p className="mt-1 text-amber-500">
            {"*".repeat(hotel.etoiles)}
            {"-".repeat(5 - hotel.etoiles)}
          </p>
          <p className="mt-1 text-slate-600">
            {hotel.localisation.ville}, {hotel.localisation.province}, {hotel.localisation.pays}
          </p>

          <p className="mt-6 leading-relaxed text-slate-600">{hotel.description}</p>

          <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {hotel.wifi && <Badge label={t("hotels_wifi")} />}
            {hotel.parking && <Badge label={t("fiche_parking")} />}
            {hotel.restaurant && <Badge label="Restaurant" />}
            {hotel.climatisation && <Badge label={t("fiche_climatisation")} />}
          </div>

          <ListeEquipements ids={hotel.equipements} langue={langue} titre={t("fiche_equipements")} />

          {chambres.length > 0 && (
            <div className="mt-10">
              <h2 className="mb-4 text-xl font-semibold">Chambres disponibles ({chambres.length})</h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {chambres.map((chambre) => (
                  <Link
                    key={chambre.id}
                    href={"/hotels/" + hotel.id + "/chambres/" + chambre.id}
                    className="block overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-slate-200 transition hover:bg-slate-100 text-slate-900"
                  >
                    <div className="aspect-video w-full overflow-hidden bg-slate-100">
                      {chambre.photos.length > 0 ? (
                        <img src={imageOptimisee(chambre.photos[0], 640)} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
                      ) : (
                        <div className="flex h-full items-center justify-center text-sm text-slate-500">{t("aucune_photo")}</div>
                      )}
                    </div>
                    <div className="p-4">
                      <h3 className="font-semibold">{chambre.nom}</h3>
                      <p className="text-sm text-slate-500">
                        {chambre.capacite} personnes - {chambre.sallesDeBain} salle{chambre.sallesDeBain > 1 ? "s" : ""} de bain
                      </p>
                      {chambre.typeLit && (
                        <p className="text-sm text-slate-500">{libelleTypeLit(chambre.typeLit)}</p>
                      )}
                      <div className="mt-2 flex flex-wrap gap-2 text-xs text-slate-500">
                        {chambre.estSuite && <span>Suite</span>}
                        {chambre.climatisation && <span>- {t("fiche_climatisation")}</span>}
                      </div>
                      <p className="mt-2 text-sm font-semibold text-blue-600">{t("hotels_voir_chambres")} →</p>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          )}

          {/* On ne reserve pas un hotel entier : la reservation se fait depuis la fiche d'une chambre. */}
          {chambres.length === 0 && (
            <p className="mt-8 rounded-xl bg-white shadow-sm ring-1 ring-slate-200 p-5 text-slate-600">{t("resa_aucune_chambre")}</p>
          )}
        </div>

        <div className="h-fit rounded-xl bg-white shadow-sm ring-1 ring-slate-200 p-6 text-slate-900">
          <p className="mb-1 text-sm text-slate-500">{t("fiche_statut")}</p>
          <p className="mb-5 font-semibold capitalize">{hotel.statut}</p>

          <a href={"https://wa.me/" + hotel.contact.whatsapp} target="_blank" className="mb-3 block w-full rounded-lg bg-green-600 py-3 text-center font-semibold hover:bg-green-700 text-white">
            {t("fiche_whatsapp")}
          </a>
          <a href={"tel:" + hotel.contact.telephone} className="mb-3 block w-full rounded-lg bg-blue-600 py-3 text-center font-semibold hover:bg-blue-700 text-white">
            {t("fiche_appeler")}
          </a>
          <Link href={"/contact?type=hotel&bien=" + hotel.id} className="block w-full rounded-lg bg-slate-100 py-3 text-center font-semibold hover:bg-slate-300">
            {t("fiche_contacter")}
          </Link>
        </div>
      </div>

      <AssistantDeco contexte={contexteIA} />
    </main>
  );
}

function libelleTypeLit(typeLit: TypeLit) {
  if (typeLit === "queen") return "Lit Queen size";
  if (typeLit === "king") return "Lit King size";
  if (typeLit === "jumeaux") return "Lits jumeaux";
  return "";
}

function Badge({ label }: { label: string }) {
  return (
    <div className="flex items-center justify-center rounded-lg bg-white shadow-sm ring-1 ring-slate-200 p-3 text-center text-sm text-slate-900">
      OK {label}
    </div>
  );
}