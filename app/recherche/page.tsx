"use client";

import Traduit from "@/components/Traduit";
import { nomPays } from "@/lib/libelles";
import FondDefilant from "@/components/FondDefilant";
import { useState } from "react";
import Link from "next/link";
import { getMaisons, getHotels } from "@/lib/store";
import SelectPays from "@/components/SelectPays";
import { Maison, Hotel } from "@/types";
import { useLanguage } from "@/lib/LanguageContext";
import { useHotelsVisibles } from "@/components/ReglagesSite";

export default function RecherchePage() {
  const { t, langue } = useLanguage();
  const hotelsVisibles = useHotelsVisibles();
  const [pays, setPays] = useState("");
  const [province, setProvince] = useState("");
  const [ville, setVille] = useState("");
  const [aRecherche, setARecherche] = useState(false);
  const [enCours, setEnCours] = useState(false);

  const [resultatsMaisons, setResultatsMaisons] = useState<Maison[]>([]);
  const [resultatsHotels, setResultatsHotels] = useState<Hotel[]>([]);

  async function handleRecherche(e: React.FormEvent) {
    e.preventDefault();
    setEnCours(true);

    const [toutesMaisons, tousHotels] = await Promise.all([getMaisons(), hotelsVisibles ? getHotels() : Promise.resolve([] as Hotel[])]);

    const maisons = toutesMaisons.filter((m) => {
      const matchPays = pays === "" || m.localisation.pays.toLowerCase().includes(pays.toLowerCase());
      const matchProvince = province === "" || m.localisation.province.toLowerCase().includes(province.toLowerCase());
      const matchVille = ville === "" || m.localisation.ville.toLowerCase().includes(ville.toLowerCase());
      return matchPays && matchProvince && matchVille;
    });

    const hotels = tousHotels.filter((h) => {
      const matchPays = pays === "" || h.localisation.pays.toLowerCase().includes(pays.toLowerCase());
      const matchProvince = province === "" || h.localisation.province.toLowerCase().includes(province.toLowerCase());
      const matchVille = ville === "" || h.localisation.ville.toLowerCase().includes(ville.toLowerCase());
      return matchPays && matchProvince && matchVille;
    });

    setResultatsMaisons(maisons);
    setResultatsHotels(hotels);
    setARecherche(true);
    setEnCours(false);
  }

  return (
    <main className="relative isolate min-h-screen page-theme px-4 py-10">
      <FondDefilant page="recherche" />
      <h1 className="mb-8 text-3xl font-bold">{t("recherche_titre")}</h1>

      <form onSubmit={handleRecherche} className="mb-10 flex flex-wrap gap-4 rounded-xl bg-white shadow-sm ring-1 ring-slate-200 p-6 text-slate-900">
        <div>
          <label className="label text-slate-600">{t("recherche_pays")}</label>
          <SelectPays value={pays} onChange={setPays} className="input w-48" />
        </div>
        <div>
          <label className="label text-slate-600">{t("recherche_province")}</label>
          <input value={province} onChange={(e) => setProvince(e.target.value)} className="input w-40" placeholder="Quebec" />
        </div>
        <div>
          <label className="label text-slate-600">{t("recherche_ville")}</label>
          <input value={ville} onChange={(e) => setVille(e.target.value)} className="input w-40" placeholder="Montreal" />
        </div>
        <div className="flex items-end">
          <button type="submit" className="rounded-lg bg-blue-600 px-6 py-3 font-semibold hover:bg-blue-700 text-white">
            {enCours ? t("recherche_en_cours") : t("recherche_bouton")}
          </button>
        </div>
      </form>

      {aRecherche && (
        <>
          <h2 className="mb-4 text-xl font-semibold">{t("accueil_maisons")} ({resultatsMaisons.length})</h2>
          <div className="mb-10 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {resultatsMaisons.map((maison) => (
              <Link key={maison.id} href={"/maisons/" + maison.id} className="rounded-xl bg-white shadow-sm ring-1 ring-slate-200 p-5 hover:bg-slate-100 text-slate-900">
                <h3 className="mb-1 font-semibold"><Traduit texte={maison.titre} /></h3>
                <p className="text-sm text-slate-600">{maison.localisation.ville}, {maison.localisation.province}, {nomPays(maison.localisation.pays, langue)}</p>
                <p className="mt-2 font-bold text-emerald-600">{maison.prix.toLocaleString("fr-CA")} $</p>
              </Link>
            ))}
          </div>

          {hotelsVisibles && (
            <>
              <h2 className="mb-4 text-xl font-semibold">{t("accueil_hotels")} ({resultatsHotels.length})</h2>
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {resultatsHotels.map((hotel) => (
                  <Link key={hotel.id} href={"/hotels/" + hotel.id} className="rounded-xl bg-white shadow-sm ring-1 ring-slate-200 p-5 hover:bg-slate-100 text-slate-900">
                    <h3 className="mb-1 font-semibold"><Traduit texte={hotel.titre} /></h3>
                    <p className="text-sm text-slate-600">{hotel.localisation.ville}, {hotel.localisation.province}, {nomPays(hotel.localisation.pays, langue)}</p>
                    <p className="mt-2 text-sm font-semibold text-blue-600">{t("hotels_voir_chambres")} →</p>
                  </Link>
                ))}
              </div>
            </>
          )}

          {resultatsMaisons.length === 0 && resultatsHotels.length === 0 && (
            <p className="text-slate-500">{t("recherche_aucun_resultat")}</p>
          )}
        </>
      )}
    </main>
  );
}