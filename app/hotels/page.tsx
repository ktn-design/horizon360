"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { getHotels, getParametres } from "@/lib/store";
import { ParametresSite, Hotel } from "@/types";
import { useLanguage } from "@/lib/LanguageContext";
import Diaporama from "@/components/Diaporama";
import { useEnregistrerVisite } from "@/lib/useEnregistrerVisite";
import { imageOptimisee } from "@/lib/imageOptimisee";
import { FiltreEquipements, correspondEquipements } from "@/components/Equipements";

export default function HotelsPage() {
  const { t, langue } = useLanguage();
  const [filtreEquipements, setFiltreEquipements] = useState<string[]>([]);
  useEnregistrerVisite("hotels");
  const [hotels, setHotels] = useState<Hotel[]>([]);
  const [etoilesMin, setEtoilesMin] = useState<number>(0);
  const [wifiSeulement, setWifiSeulement] = useState<boolean>(false);
  const [parametres, setParametres] = useState<ParametresSite | null>(null);
  const [charge, setCharge] = useState(false);
  const [rechercheIA, setRechercheIA] = useState("");
  const [enCoursIA, setEnCoursIA] = useState(false);
  const [filtreVille, setFiltreVille] = useState("");
  const [messageIA, setMessageIA] = useState("");

  useEffect(() => {
    async function charger() {
      const [h, p] = await Promise.all([getHotels(), getParametres()]);
      setHotels(h);
      setParametres(p);
      setCharge(true);
    }
    charger();
  }, []);

  async function handleRechercheIA(e: React.FormEvent) {
    e.preventDefault();
    if (!rechercheIA.trim()) return;
    setEnCoursIA(true);
    setMessageIA("");

    try {
      const res = await fetch("/api/recherche-ia", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: rechercheIA }),
      });
      const data = await res.json();
      const c = data.criteres || {};

      // Un hotel n'a pas de prix (on reserve une chambre) : seule la ville sert ici.
      // La recherche par prix se fait sur la page des chambres.
      const aUnCritere = c.ville;

      if (!aUnCritere) {
        setMessageIA(t("ia_incompris_court"));
        setEnCoursIA(false);
        return;
      }

      setFiltreVille(c.ville || "");
    } catch (err) {
      setMessageIA(t("ia_erreur"));
    }

    setEnCoursIA(false);
  }

  const hotelsFiltres = hotels.filter((hotel) => {
    const matchEtoiles = hotel.etoiles >= etoilesMin;
    const matchWifi = !wifiSeulement || hotel.wifi;
    const matchVille = filtreVille === "" || hotel.localisation.ville.toLowerCase().includes(filtreVille.toLowerCase());
    return matchEtoiles && matchWifi && matchVille && correspondEquipements(hotel.equipements, filtreEquipements);
  });

  const aRechercheActive = filtreVille !== "";

  const styleFond = parametres?.imageHotelsUrl
    ? {
        backgroundImage: `linear-gradient(var(--theme-voile), var(--theme-voile)), url(${imageOptimisee(parametres.imageHotelsUrl, 1200)})`,
        backgroundSize: "cover",
        backgroundPosition: "center",
        backgroundAttachment: "fixed",
      }
    : {};

  if (!charge) return <main className="min-h-screen page-theme px-4 py-10">{t("chargement")}</main>;

  return (
    <main className="min-h-screen page-theme px-4 py-10" style={styleFond}>
      <h1 className="mb-8 text-3xl font-bold">{t("hotels_titre")}</h1>

      <form onSubmit={handleRechercheIA} className="mb-6 rounded-xl bg-purple-50 border border-purple-200 p-6">
        <label className="mb-2 block text-sm font-semibold text-purple-700">{t("ia_titre")}</label>
        <div className="flex flex-wrap gap-3">
          <input
            value={rechercheIA}
            onChange={(e) => setRechercheIA(e.target.value)}
            placeholder={t("ia_placeholder_hotels")}
            className="input flex-1"
            disabled={enCoursIA}
          />
          <button type="submit" disabled={enCoursIA} className="flex items-center gap-2 rounded-lg bg-purple-600 px-6 py-3 font-semibold hover:bg-purple-700 disabled:opacity-70 text-white">
            {enCoursIA && (
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent"></span>
            )}
            {enCoursIA ? t("ia_analyse") : t("ia_bouton")}
          </button>
        </div>
        {messageIA && (
          <p className="mt-2 text-sm text-amber-500">{messageIA}</p>
        )}
        {filtreVille && !messageIA && (
          <p className="mt-2 text-xs text-purple-700">
            {t("ia_filtres_appliques")} {t("ia_ville") + " " + filtreVille}
          </p>
        )}
      </form>

      <Link
        href="/chambres"
        className="mb-10 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white/95 shadow-sm ring-1 ring-slate-200 p-5 transition hover:bg-white text-slate-900"
      >
        <span className="text-slate-600">{t("chambres_lien_hotels")}</span>
        <span className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white">{t("chambres_lien_hotels_action")}</span>
      </Link>

      <div className="mb-10 flex flex-wrap items-end gap-6 rounded-xl bg-white/95 shadow-sm ring-1 ring-slate-200 p-6 text-slate-900">
        <div>
          <label className="label text-slate-600">
            {t("hotels_etoiles_min")} : {etoilesMin}
          </label>
          <input
            type="range"
            min="0"
            max="5"
            value={etoilesMin}
            onChange={(e) => setEtoilesMin(Number(e.target.value))}
            className="w-48"
          />
        </div>


        <label className="flex items-center gap-2 text-sm text-slate-600">
          <input
            type="checkbox"
            checked={wifiSeulement}
            onChange={(e) => setWifiSeulement(e.target.checked)}
          />
          {t("hotels_wifi")}
        </label>


        {aRechercheActive && (
          <button
            type="button"
            onClick={() => { setFiltreVille(""); setMessageIA(""); }}
            className="rounded-lg bg-slate-100 px-4 py-2 text-sm hover:bg-slate-300"
          >
            {t("ia_effacer")}
          </button>
        )}
      </div>

      {hotels.some((b) => (b.equipements || []).length > 0) && (
        <div className="-mt-6 mb-10 rounded-xl bg-white/95 shadow-sm ring-1 ring-slate-200 p-5 text-slate-900">
          <FiltreEquipements
            disponibles={hotels.flatMap((b) => b.equipements || [])}
            choisis={filtreEquipements}
            onChange={setFiltreEquipements}
            langue={langue}
            titre={t("filtre_equipements")}
          />
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {hotelsFiltres.map((hotel) => (
          <Link
            key={hotel.id}
            href={"/hotels/" + hotel.id}
            className="overflow-hidden rounded-xl bg-white/95 shadow-sm ring-1 ring-slate-200 transition hover:bg-white text-slate-900"
          >
            <div className="aspect-video w-full overflow-hidden bg-slate-100">
              {hotel.photos.length > 0 ? (
                <img src={imageOptimisee(hotel.photos[0], 640)} alt={hotel.titre} loading="lazy" decoding="async" className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full items-center justify-center text-slate-500 text-sm">{t("aucune_photo")}</div>
              )}
            </div>
            <div className="p-5">
              <h2 className="mb-2 text-xl font-semibold">{hotel.titre}</h2>
              <p className="mb-1 text-slate-600">
                {hotel.localisation.ville}, {hotel.localisation.province}
              </p>
              <p className="mb-1 text-amber-500">
                {"*".repeat(hotel.etoiles)}
                {"-".repeat(5 - hotel.etoiles)}
              </p>
              <div className="mb-2 flex flex-wrap gap-2 text-xs text-slate-500">
                {hotel.wifi && <span>{t("hotels_wifi")}</span>}
                {hotel.parking && <span>- {t("fiche_parking")}</span>}
                {hotel.restaurant && <span>- Restaurant</span>}
              </div>
              {hotel.visiteVirtuelle && (
                <span className="mt-3 inline-block rounded-full bg-blue-600 px-3 py-1 text-xs text-white">
                  {t("fiche_visite_virtuelle")}
                </span>
              )}
            </div>
          </Link>
        ))}
      </div>

      {hotelsFiltres.length === 0 && (
        <p className="mt-10 text-center text-slate-500">{t("hotels_aucun_resultat")}</p>
      )}
    </main>
  );
}