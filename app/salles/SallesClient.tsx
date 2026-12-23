"use client";

import Traduit from "@/components/Traduit";
import FondDefilant from "@/components/FondDefilant";
import { useState } from "react";
import Link from "next/link";
import { TypeEvenement, Salle, ParametresSite } from "@/types";
import { useLanguage } from "@/lib/LanguageContext";
import { useEnregistrerVisite } from "@/lib/useEnregistrerVisite";
import { plafondPrix } from "@/lib/prix";
import { imageOptimisee } from "@/lib/imageOptimisee";
import { FiltreEquipements, correspondEquipements } from "@/components/Equipements";

// Les donnees arrivent deja chargees du serveur (app/salles/page.tsx) : affichage immediat.
export default function SallesClient({ salles, parametres }: { salles: Salle[]; parametres: ParametresSite }) {
  const { t, langue } = useLanguage();
  const [filtreEquipements, setFiltreEquipements] = useState<string[]>([]);
  useEnregistrerVisite("salles");

  const evenementsListe: { valeur: TypeEvenement; label: string }[] = [
    { valeur: "mariage", label: t("evenement_mariage") },
    { valeur: "anniversaire", label: t("evenement_anniversaire") },
    { valeur: "bal", label: t("evenement_bal") },
    { valeur: "deuil", label: t("evenement_deuil") },
    { valeur: "fete", label: t("evenement_fete") },
    { valeur: "conference", label: t("evenement_conference") },
    { valeur: "polyvalente", label: t("evenement_polyvalente") },
  ];

  const [evenementFiltre, setEvenementFiltre] = useState<string>("tous");
  const [capaciteMin, setCapaciteMin] = useState<number>(0);
  const [prixMax, setPrixMax] = useState<number | null>(null);
  const [prixMinIA, setPrixMinIA] = useState<number>(0);
  const [rechercheIA, setRechercheIA] = useState("");
  const [enCoursIA, setEnCoursIA] = useState(false);
  const [filtreVille, setFiltreVille] = useState("");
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

      const aUnCritere = c.prixMax || c.prixMin || c.ville;

      if (!aUnCritere) {
        setMessageIA(t("ia_incompris_court"));
        setEnCoursIA(false);
        return;
      }

      if (c.prixMax) setPrixMax(Number(c.prixMax));
      if (c.prixMin) setPrixMinIA(Number(c.prixMin));
      setFiltreVille(c.ville || "");
    } catch (err) {
      setMessageIA(t("ia_erreur"));
    }

    setEnCoursIA(false);
  }

  // Le curseur va jusqu'au prix le plus eleve du catalogue ; tout a droite = aucun plafond.
  const plafond = plafondPrix(salles.map((b) => b.prix), 100);

  const sallesFiltrees = salles.filter((salle) => {
    const matchEvenement =
      evenementFiltre === "tous" ||
      salle.evenementsAcceptes.includes(evenementFiltre as TypeEvenement) ||
      salle.evenementsAcceptes.includes("polyvalente");
    const matchCapacite = salle.capacite >= capaciteMin;
    const matchPrix = (prixMax === null || salle.prix <= prixMax) && salle.prix >= prixMinIA;
    const matchVille = filtreVille === "" || salle.localisation.ville.toLowerCase().includes(filtreVille.toLowerCase());
    return matchEvenement && matchCapacite && matchPrix && matchVille && correspondEquipements(salle.equipements, filtreEquipements);
  });

  const aRechercheActive = filtreVille || prixMinIA > 0;


  return (
    <main className="relative isolate min-h-screen page-theme px-4 py-10">
      <FondDefilant page="salles" parametres={parametres} voile="leger" />
      <h1 className="mb-8 text-3xl font-bold">{t("salles_titre")}</h1>

      <form onSubmit={handleRechercheIA} className="mb-6 rounded-xl bg-purple-50 border border-purple-200 p-6">
        <label className="mb-2 block text-sm font-semibold text-purple-700">{t("ia_titre")}</label>
        <div className="flex flex-wrap gap-3">
          <input
            value={rechercheIA}
            onChange={(e) => setRechercheIA(e.target.value)}
            placeholder={t("ia_placeholder_salles")}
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
        {(filtreVille || prixMinIA > 0) && !messageIA && (
          <p className="mt-2 text-xs text-purple-700">
            {t("ia_filtres_appliques")} {filtreVille && t("ia_ville") + " " + filtreVille + " "} {prixMinIA > 0 && t("ia_prix_min") + " " + prixMinIA.toLocaleString("fr-CA") + "$"}
          </p>
        )}
      </form>

      <div className="mb-10 flex flex-wrap gap-4 rounded-xl bg-white/95 shadow-sm ring-1 ring-slate-200 p-6 text-slate-900">
        <div>
          <label className="label text-slate-600">{t("salles_type_evenement")}</label>
          <select
            value={evenementFiltre}
            onChange={(e) => setEvenementFiltre(e.target.value)}
            className="rounded bg-slate-100 px-3 py-2"
          >
            <option value="tous">{t("salles_tous")}</option>
            {evenementsListe.map((ev) => (
              <option key={ev.valeur} value={ev.valeur}>{ev.label}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="label text-slate-600">
            {t("salles_capacite_min")} : {capaciteMin} {t("salles_personnes")}
          </label>
          <input
            type="range"
            min="0"
            max="1000"
            step="10"
            value={capaciteMin}
            onChange={(e) => setCapaciteMin(Number(e.target.value))}
            className="w-48"
          />
        </div>

        <div>
          <label className="label text-slate-600">
            {t("salles_prix_max")} : {(prixMax ?? plafond).toLocaleString("fr-CA")} $
          </label>
          <input
            type="range"
            min="0"
            max={plafond}
            step="100"
            value={prixMax ?? plafond}
            onChange={(e) => setPrixMax(Number(e.target.value) >= plafond ? null : Number(e.target.value))}
            className="w-48"
          />
        </div>

        {aRechercheActive && (
          <button
            type="button"
            onClick={() => { setFiltreVille(""); setPrixMinIA(0); setMessageIA(""); }}
            className="rounded-lg bg-slate-100 px-4 py-2 text-sm hover:bg-slate-300"
          >
            {t("ia_effacer")}
          </button>
        )}
      </div>

      {salles.some((b) => (b.equipements || []).length > 0) && (
        <div className="-mt-6 mb-10 rounded-xl bg-white/95 shadow-sm ring-1 ring-slate-200 p-5 text-slate-900">
          <FiltreEquipements
            disponibles={salles.flatMap((b) => b.equipements || [])}
            choisis={filtreEquipements}
            onChange={setFiltreEquipements}
            langue={langue}
            titre={t("filtre_equipements")}
          />
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {sallesFiltrees.map((salle, rang) => (
          <Link
            key={salle.id}
            href={"/salles/" + salle.id}
            className="rounded-xl bg-white/95 shadow-sm ring-1 ring-slate-200 p-5 transition hover:bg-white text-slate-900"
          >
            {salle.photos.length > 0 && (
              <div className="relative mb-3">
                <img src={imageOptimisee(salle.photos[0], 640)} alt="" loading={rang < 3 ? "eager" : "lazy"} fetchPriority={rang < 3 ? "high" : "auto"} decoding="async" className="h-40 w-full rounded-lg object-cover" />
                {salle.photos.length > 1 && (
                  <span className="absolute bottom-2 right-2 rounded-full bg-black/60 px-2.5 py-0.5 text-xs font-semibold text-white">📷 {salle.photos.length}</span>
                )}
              </div>
            )}
            <h2 className="mb-2 text-xl font-semibold"><Traduit texte={salle.titre} /></h2>
            <p className="mb-1 text-slate-600">
              {salle.localisation.ville}, {salle.localisation.province}
            </p>
            <p className="mb-2 text-lg font-bold text-emerald-600">
              {salle.prix.toLocaleString("fr-CA")} $
            </p>
            <p className="mb-2 text-sm text-slate-500">
              {t("fiche_capacite")} : {salle.capacite} {t("salles_personnes")} - {salle.superficie} m2
            </p>
            <div className="flex flex-wrap gap-1">
              {salle.evenementsAcceptes.map((ev) => (
                <span key={ev} className="rounded-full bg-slate-100 px-2 py-1 text-xs">
                  {evenementsListe.find((e) => e.valeur === ev)?.label || ev}
                </span>
              ))}
            </div>
            {salle.visiteVirtuelle && (
              <span className="mt-3 inline-block rounded-full bg-blue-600 px-3 py-1 text-xs text-white">
                {t("fiche_visite_virtuelle")}
              </span>
            )}
            {salle.maquette3dUrl && (
              <span className="ml-2 mt-3 inline-block rounded-full bg-purple-600 px-3 py-1 text-xs text-white">{t("maquette_badge")}</span>
            )}
          </Link>
        ))}
      </div>

      {sallesFiltrees.length === 0 && (
        <p className="mt-10 text-center text-slate-500">{t("salles_aucun_resultat")}</p>
      )}
    </main>
  );
}