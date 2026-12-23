"use client";

import Traduit from "@/components/Traduit";
import FondDefilant from "@/components/FondDefilant";
import { useState } from "react";
import Link from "next/link";
import { ParametresSite, Maison } from "@/types";
import { useLanguage } from "@/lib/LanguageContext";
import { useEnregistrerVisite } from "@/lib/useEnregistrerVisite";
import { plafondPrix } from "@/lib/prix";
import { imageOptimisee } from "@/lib/imageOptimisee";
import { FiltreEquipements, correspondEquipements } from "@/components/Equipements";

// Les donnees arrivent deja chargees du serveur (app/maisons/page.tsx) : affichage immediat.
export default function MaisonsClient({ maisons, parametres }: { maisons: Maison[]; parametres: ParametresSite }) {
  const { t, langue } = useLanguage();
  const [filtreEquipements, setFiltreEquipements] = useState<string[]>([]);
  useEnregistrerVisite("maisons");
  const [transactionFiltre, setTransactionFiltre] = useState<string>("toutes");
  const [prixMax, setPrixMax] = useState<number | null>(null);
  const [prixMinIA, setPrixMinIA] = useState<number>(0);
  const [chambresMin, setChambresMin] = useState<number>(0);
  const [rechercheIA, setRechercheIA] = useState("");
  const [enCoursIA, setEnCoursIA] = useState(false);
  const [filtreVille, setFiltreVille] = useState("");
  const [filtreQuartier, setFiltreQuartier] = useState("");
  const [messageIA, setMessageIA] = useState("");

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

      const aUnCritere = c.prixMax || c.prixMin || c.chambresMin || c.typeTransaction || c.ville || c.quartier;

      if (!aUnCritere) {
        setMessageIA(t("ia_incompris"));
        setEnCoursIA(false);
        return;
      }

      if (c.prixMax) setPrixMax(Number(c.prixMax));
      if (c.prixMin) setPrixMinIA(Number(c.prixMin));
      if (c.chambresMin) setChambresMin(Number(c.chambresMin));
      if (c.typeTransaction) setTransactionFiltre(c.typeTransaction);
      setFiltreVille(c.ville || "");
      setFiltreQuartier(c.quartier || "");
    } catch (err) {
      setMessageIA(t("ia_erreur"));
    }

    setEnCoursIA(false);
  }

  // Le curseur va jusqu'au prix le plus eleve du catalogue ; tout a droite = aucun plafond.
  const plafond = plafondPrix(maisons.map((b) => b.prix), 10000);

  const maisonsFiltrees = maisons.filter((maison) => {
    const matchTransaction =
      transactionFiltre === "toutes" || maison.transaction === transactionFiltre;
    const matchPrix = (prixMax === null || maison.prix <= prixMax) && maison.prix >= prixMinIA;
    const matchChambres = maison.chambres >= chambresMin;
    const matchVille = filtreVille === "" || maison.localisation.ville.toLowerCase().includes(filtreVille.toLowerCase());
    const matchQuartier = filtreQuartier === "" || (maison.localisation.quartier || "").toLowerCase().includes(filtreQuartier.toLowerCase());
    return matchTransaction && matchPrix && matchChambres && matchVille && matchQuartier && correspondEquipements(maison.equipements, filtreEquipements);
  });

  const aRechercheActive = filtreVille || filtreQuartier || prixMinIA > 0;


  return (
    <main className="relative isolate min-h-screen page-theme px-4 py-10">
      <FondDefilant page="maisons" parametres={parametres} voile="leger" />
      <h1 className="mb-8 text-3xl font-bold">{t("maisons_titre")}</h1>

      <form onSubmit={handleRechercheIA} className="mb-6 rounded-xl bg-purple-50 border border-purple-200 p-6">
        <label className="mb-2 block text-sm font-semibold text-purple-700">{t("ia_titre")}</label>
        <div className="flex flex-wrap gap-3">
          <input
            value={rechercheIA}
            onChange={(e) => setRechercheIA(e.target.value)}
            placeholder={t("ia_placeholder_maisons")}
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
        {(filtreVille || filtreQuartier || prixMinIA > 0) && !messageIA && (
          <p className="mt-2 text-xs text-purple-700">
            {t("ia_filtres_appliques")} {filtreVille && t("ia_ville") + " " + filtreVille + " "} {filtreQuartier && t("ia_quartier") + " " + filtreQuartier + " "} {prixMinIA > 0 && t("ia_prix_min") + " " + prixMinIA.toLocaleString("fr-CA") + "$"}
          </p>
        )}
      </form>

      <div className="mb-10 flex flex-wrap gap-4 rounded-xl bg-white/95 shadow-sm ring-1 ring-slate-200 p-6 text-slate-900">
        <div>
          <label className="label text-slate-600">{t("maisons_type")}</label>
          <select
            value={transactionFiltre}
            onChange={(e) => setTransactionFiltre(e.target.value)}
            className="rounded bg-slate-100 px-3 py-2"
          >
            <option value="toutes">{t("maisons_toutes")}</option>
            <option value="vente">{t("maisons_vente")}</option>
            <option value="location">{t("maisons_location")}</option>
            <option value="location_courte_duree">{t("maisons_courte_duree")}</option>
          </select>
        </div>

        <div>
          <label className="label text-slate-600">
            {t("maisons_prix_max")} : {(prixMax ?? plafond).toLocaleString("fr-CA")} $
          </label>
          <input
            type="range"
            min="0"
            max={plafond}
            step="10000"
            value={prixMax ?? plafond}
            onChange={(e) => setPrixMax(Number(e.target.value) >= plafond ? null : Number(e.target.value))}
            className="w-48"
          />
        </div>

        <div>
          <label className="label text-slate-600">
            {t("maisons_chambres_min")} : {chambresMin}
          </label>
          <input
            type="range"
            min="0"
            max="10"
            value={chambresMin}
            onChange={(e) => setChambresMin(Number(e.target.value))}
            className="w-48"
          />
        </div>

        {aRechercheActive && (
          <div className="flex items-end">
            <button
              type="button"
              onClick={() => { setFiltreVille(""); setFiltreQuartier(""); setPrixMinIA(0); setMessageIA(""); }}
              className="rounded-lg bg-slate-100 px-4 py-2 text-sm hover:bg-slate-300"
            >
              {t("ia_effacer")}
            </button>
          </div>
        )}
      </div>

      {maisons.some((b) => (b.equipements || []).length > 0) && (
        <div className="-mt-6 mb-10 rounded-xl bg-white/95 shadow-sm ring-1 ring-slate-200 p-5 text-slate-900">
          <FiltreEquipements
            disponibles={maisons.flatMap((b) => b.equipements || [])}
            choisis={filtreEquipements}
            onChange={setFiltreEquipements}
            langue={langue}
            titre={t("filtre_equipements")}
          />
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {maisonsFiltrees.map((maison, rang) => (
          <Link
            key={maison.id}
            href={"/maisons/" + maison.id}
            className="overflow-hidden rounded-xl bg-white/95 shadow-sm ring-1 ring-slate-200 transition hover:bg-white text-slate-900"
          >
            <div className="relative aspect-video w-full overflow-hidden bg-slate-100">
              {maison.photos.length > 1 && (
                <span className="absolute bottom-2 right-2 rounded-full bg-black/60 px-2.5 py-0.5 text-xs font-semibold text-white">📷 {maison.photos.length}</span>
              )}
              {maison.photos.length > 0 ? (
                <img src={imageOptimisee(maison.photos[0], 640)} alt={maison.titre} loading={rang < 3 ? "eager" : "lazy"} fetchPriority={rang < 3 ? "high" : "auto"} decoding="async" className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full items-center justify-center text-slate-500 text-sm">{t("aucune_photo")}</div>
              )}
            </div>
            <div className="p-5">
              <h2 className="mb-2 text-xl font-semibold"><Traduit texte={maison.titre} /></h2>
              <p className="mb-1 text-slate-600">
                {maison.localisation.ville}, {maison.localisation.province}
              </p>
              <p className="mb-2 text-lg font-bold text-emerald-600">
                {maison.prix.toLocaleString("fr-CA")} $
                {maison.transaction === "location" && " " + t("fiche_mois")}
              </p>
              <p className="text-sm text-slate-500">
                {maison.chambres} {t("maisons_ch")} - {maison.sallesDeBain} {t("maisons_sdb")} - {maison.superficie} m2
              </p>
              {maison.visiteVirtuelle && (
                <span className="mt-3 inline-block rounded-full bg-blue-600 px-3 py-1 text-xs text-white">
                  {t("fiche_visite_virtuelle")}
                </span>
              )}
              {maison.maquette3dUrl && (
                <span className="ml-2 mt-3 inline-block rounded-full bg-purple-600 px-3 py-1 text-xs text-white">{t("maquette_badge")}</span>
              )}
            </div>
          </Link>
        ))}
      </div>

      {maisonsFiltrees.length === 0 && (
        <p className="mt-10 text-center text-slate-500">{t("maisons_aucun_resultat")}</p>
      )}
    </main>
  );
}