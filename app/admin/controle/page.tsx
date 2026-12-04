"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  CapaciteSite,
  DemandeSuppression,
  FORFAITS,
  NOMS_ELEMENTS,
  getCapacite,
  getDemandesSuppression,
  tailleLisible,
  traiterDemande,
} from "@/lib/controle";
import { texteErreur } from "@/lib/erreurs";

type Forfait = keyof typeof FORFAITS;

// Lien vers la page d'administration de l'element concerne par une demande.
function lienElement(d: DemandeSuppression): string | null {
  switch (d.type) {
    case "hotel":
      return "/admin/hotels/" + d.elementId;
    case "chambre":
      return d.parentId ? "/admin/hotels/" + d.parentId + "/chambres/" + d.elementId : null;
    case "maison":
      return "/admin/maisons/" + d.elementId;
    case "immeuble":
      return d.parentId ? "/admin/societes/" + d.parentId + "/immeubles" : null;
    case "societe":
      return "/admin/societes";
  }
}

// Administrateur principal : capacite du projet Supabase et demandes de suppression.
export default function ControlePage() {
  const [capacite, setCapacite] = useState<CapaciteSite | null>(null);
  const [erreurCapacite, setErreurCapacite] = useState("");
  const [demandes, setDemandes] = useState<DemandeSuppression[] | null>(null);
  const [erreurDemandes, setErreurDemandes] = useState("");
  const [forfait, setForfait] = useState<Forfait>(() =>
    typeof window !== "undefined" && localStorage.getItem("h360-forfait-supabase") === "pro" ? "pro" : "gratuit"
  );
  const [enCours, setEnCours] = useState<string | null>(null);

  const chargerDemandes = useCallback(async () => {
    try {
      setDemandes(await getDemandesSuppression());
      setErreurDemandes("");
    } catch (e) {
      setErreurDemandes(texteErreur(e));
      setDemandes([]);
    }
  }, []);

  useEffect(() => {
    let actif = true;
    getCapacite()
      .then((c) => actif && setCapacite(c))
      .catch((e) => actif && setErreurCapacite(texteErreur(e)));
    getDemandesSuppression()
      .then((d) => actif && setDemandes(d))
      .catch((e) => {
        if (!actif) return;
        setErreurDemandes(texteErreur(e));
        setDemandes([]);
      });
    return () => {
      actif = false;
    };
  }, []);

  function changerForfait(f: Forfait) {
    setForfait(f);
    localStorage.setItem("h360-forfait-supabase", f);
  }

  async function traiter(d: DemandeSuppression, approuver: boolean) {
    const question = approuver
      ? "Approuver et SUPPRIMER DÉFINITIVEMENT « " + d.elementNom + " » (" + NOMS_ELEMENTS[d.type] + ") ?"
      : "Refuser la demande de suppression de « " + d.elementNom + " » ?";
    if (!confirm(question)) return;
    const reponse = prompt("Message pour " + (d.demandeurEmail || "l'administrateur") + " (facultatif) :") ?? undefined;
    setEnCours(d.id);
    try {
      await traiterDemande(d, approuver, reponse);
      await chargerDemandes();
    } catch (e) {
      alert(texteErreur(e));
    }
    setEnCours(null);
  }

  const limites = FORFAITS[forfait];
  const stockageTotal = capacite ? capacite.stockage.reduce((s, x) => s + x.octets, 0) : 0;
  const enAttente = (demandes || []).filter((d) => d.statut === "en_attente");
  const traitees = (demandes || []).filter((d) => d.statut !== "en_attente");

  return (
    <main className="min-h-screen page-theme px-4 py-10">
      <Link href="/admin/dashboard" className="mb-6 inline-block text-slate-500 hover:text-slate-900">
        ← Retour au tableau de bord
      </Link>
      <h1 className="text-3xl font-bold">🛡️ Contrôle</h1>
      <p className="mt-1 text-slate-600">Capacité de la base de données et demandes de suppression des administrateurs secondaires.</p>

      {/* ------------------------- Demandes ------------------------- */}
      <section className="mt-8">
        <h2 className="mb-3 text-2xl font-semibold">
          Demandes de suppression {enAttente.length > 0 && <span className="ml-2 rounded-full bg-amber-500 px-3 py-0.5 text-base text-amber-950">{enAttente.length}</span>}
        </h2>
        {erreurDemandes && <p className="mb-4 rounded-lg bg-red-50 p-4 text-sm text-red-700 ring-1 ring-red-200">{erreurDemandes}</p>}
        {demandes === null ? (
          <p className="text-slate-500">Chargement...</p>
        ) : enAttente.length === 0 ? (
          <p className="rounded-2xl bg-white p-6 text-slate-600 ring-1 ring-slate-200">Aucune demande en attente.</p>
        ) : (
          <div className="space-y-3">
            {enAttente.map((d) => {
              const lien = lienElement(d);
              return (
                <article key={d.id} className="rounded-2xl bg-white p-5 text-slate-900 shadow-sm ring-1 ring-slate-200">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{NOMS_ELEMENTS[d.type]}</p>
                      <p className="text-lg font-semibold">
                        {d.elementNom}
                        {lien && (
                          <Link href={lien} className="ml-2 text-sm font-normal text-blue-700 hover:underline">
                            voir
                          </Link>
                        )}
                      </p>
                      <p className="text-sm text-slate-600">
                        Demandé par <strong>{d.demandeurEmail || "un administrateur"}</strong> le{" "}
                        {new Date(d.createdAt).toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" })}
                      </p>
                      {d.motif && <p className="mt-2 rounded-lg bg-slate-50 p-3 text-sm text-slate-700 ring-1 ring-slate-200">« {d.motif} »</p>}
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => traiter(d, true)}
                        disabled={enCours === d.id}
                        className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                      >
                        Approuver et supprimer
                      </button>
                      <button
                        type="button"
                        onClick={() => traiter(d, false)}
                        disabled={enCours === d.id}
                        className="rounded-lg bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-200 disabled:opacity-50"
                      >
                        Refuser
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {traitees.length > 0 && (
          <details className="mt-4 rounded-2xl bg-white p-4 text-slate-900 ring-1 ring-slate-200">
            <summary className="cursor-pointer font-semibold">Demandes déjà traitées ({traitees.length})</summary>
            <ul className="mt-3 divide-y divide-slate-100 text-sm">
              {traitees.map((d) => (
                <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span>
                    {NOMS_ELEMENTS[d.type]} « {d.elementNom} » · {d.demandeurEmail}
                    {d.reponse && <span className="text-slate-500"> · réponse : {d.reponse}</span>}
                  </span>
                  <span className={"rounded-full px-2 py-0.5 text-xs font-semibold " + (d.statut === "approuvee" ? "bg-red-100 text-red-800" : "bg-slate-100 text-slate-700")}>
                    {d.statut === "approuvee" ? "Supprimé" : "Refusé"}
                  </span>
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>

      {/* ------------------------- Capacite ------------------------- */}
      <section className="mt-12">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-2xl font-semibold">Capacité Supabase</h2>
          <label className="flex items-center gap-2 text-sm">
            Votre forfait :
            <select value={forfait} onChange={(e) => changerForfait(e.target.value as Forfait)} className="input w-auto py-2">
              {Object.entries(FORFAITS).map(([id, f]) => (
                <option key={id} value={id}>
                  {f.nom}
                </option>
              ))}
            </select>
          </label>
        </div>
        {erreurCapacite && <p className="rounded-lg bg-red-50 p-4 text-sm text-red-700 ring-1 ring-red-200">{erreurCapacite}</p>}
        {!capacite && !erreurCapacite && <p className="text-slate-500">Chargement...</p>}
        {capacite && (
          <>
            <div className="grid gap-4 md:grid-cols-3">
              <Jauge titre="Base de données" utilise={capacite.base_octets} limite={limites.base} format={tailleLisible} />
              <Jauge titre="Photos et fichiers" utilise={stockageTotal} limite={limites.stockage} format={tailleLisible} />
              <Jauge
                titre="Comptes (clients et admins)"
                utilise={capacite.comptes}
                limite={limites.comptes}
                format={(n) => n.toLocaleString("fr-FR")}
                note={capacite.comptes_actifs_30j + " connecté(s) ces 30 derniers jours (limite : utilisateurs actifs par mois)"}
              />
            </div>

            <div className="mt-6 grid gap-6 lg:grid-cols-2">
              <div className="rounded-2xl bg-white p-5 text-slate-900 shadow-sm ring-1 ring-slate-200">
                <h3 className="mb-3 font-semibold">Fichiers par espace de stockage</h3>
                <ul className="space-y-1 text-sm">
                  {capacite.stockage.map((s) => (
                    <li key={s.espace} className="flex justify-between gap-2">
                      <span>{s.espace}</span>
                      <span className="text-slate-600">
                        {tailleLisible(s.octets)} · {s.fichiers.toLocaleString("fr-FR")} fichier(s)
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="rounded-2xl bg-white p-5 text-slate-900 shadow-sm ring-1 ring-slate-200">
                <h3 className="mb-3 font-semibold">Tables les plus lourdes</h3>
                <ul className="space-y-1 text-sm">
                  {capacite.tables.map((t) => (
                    <li key={t.nom} className="flex justify-between gap-2">
                      <span>{t.nom}</span>
                      <span className="text-slate-600">
                        {tailleLisible(t.octets)} · ~{t.lignes.toLocaleString("fr-FR")} ligne(s)
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
            <p className="mt-3 text-xs text-slate-500">
              Limites indicatives du forfait choisi (voir supabase.com/pricing). La bande passante n&apos;est visible que dans le tableau de bord Supabase.
            </p>
          </>
        )}
      </section>
    </main>
  );
}

function Jauge({ titre, utilise, limite, format, note }: { titre: string; utilise: number; limite: number; format: (n: number) => string; note?: string }) {
  const pourcent = Math.min(100, (utilise / limite) * 100);
  const couleur = pourcent >= 90 ? "bg-red-600" : pourcent >= 70 ? "bg-amber-500" : "bg-emerald-600";
  return (
    <div className="rounded-2xl bg-white p-5 text-slate-900 shadow-sm ring-1 ring-slate-200">
      <p className="text-sm font-semibold text-slate-600">{titre}</p>
      <p className="mt-1 text-2xl font-bold">
        {format(utilise)} <span className="text-base font-normal text-slate-500">/ {format(limite)}</span>
      </p>
      <div className="mt-3 h-3 overflow-hidden rounded-full bg-slate-100">
        <div className={"h-full rounded-full " + couleur} style={{ width: Math.max(pourcent, 1) + "%" }} />
      </div>
      <p className="mt-1 text-sm text-slate-600">
        {pourcent < 1 ? "moins de 1" : Math.round(pourcent)} % utilisé · reste {format(Math.max(0, limite - utilise))}
      </p>
      {note && <p className="mt-1 text-xs text-slate-500">{note}</p>}
    </div>
  );
}
