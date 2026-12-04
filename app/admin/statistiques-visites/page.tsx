"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";

// Statistiques des visites 360 et de la regie publicitaire (table evenements_visites,
// migration 20261218_statistiques_visites360.sql).

interface Evenement {
  bien_type: "maison" | "hotel" | "salle" | "chambre";
  bien_id: string;
  evenement: string;
  piece: string | null;
  repere: string | null;
  libelle: string | null;
  annonceur: string | null;
  visiteur: string | null;
  created_at: string;
}

const PERIODES = [
  { jours: 7, nom: "7 jours" },
  { jours: 30, nom: "30 jours" },
  { jours: 90, nom: "90 jours" },
  { jours: 365, nom: "12 mois" },
];

const NOMS_TYPES: Record<Evenement["bien_type"], string> = { maison: "Maison", hotel: "Hôtel", salle: "Salle", chambre: "Chambre" };
const CLICS = new Set(["clic_objet", "clic_hologramme", "clic_video", "clic_lien", "lecture_youtube"]);

function compter<T>(liste: T[], cle: (x: T) => string | null): Map<string, T[]> {
  const groupes = new Map<string, T[]>();
  for (const x of liste) {
    const c = cle(x);
    if (c === null) continue;
    groupes.set(c, [...(groupes.get(c) || []), x]);
  }
  return groupes;
}

function nombre(n: number): string {
  return n.toLocaleString("fr-FR");
}

function pourcentage(a: number, b: number): string {
  return b ? (Math.round((a / b) * 1000) / 10).toLocaleString("fr-FR") + " %" : "—";
}

export default function StatistiquesVisitesPage() {
  const [jours, setJours] = useState(30);
  const [evenements, setEvenements] = useState<Evenement[] | null>(null);
  const [erreur, setErreur] = useState("");
  const [noms, setNoms] = useState<Map<string, string>>(new Map());

  useEffect(() => {
    let actif = true;
    const depuis = new Date(Date.now() - jours * 86400000).toISOString();
    supabase
      .from("evenements_visites")
      .select("bien_type,bien_id,evenement,piece,repere,libelle,annonceur,visiteur,created_at")
      .gte("created_at", depuis)
      .order("created_at", { ascending: false })
      .limit(20000)
      .then(({ data, error }) => {
        if (!actif) return;
        if (error) {
          setErreur(
            /evenements_visites/.test(error.message)
              ? "Exécutez d'abord la migration 20261218_statistiques_visites360.sql dans Supabase (SQL Editor)."
              : error.message
          );
          setEvenements([]);
        } else {
          setErreur("");
          setEvenements((data || []) as Evenement[]);
        }
      });
    return () => {
      actif = false;
    };
  }, [jours]);

  // Noms des biens (pour afficher autre chose que des identifiants).
  useEffect(() => {
    Promise.all([
      supabase.from("maisons").select("id,titre"),
      supabase.from("hotels").select("id,nom"),
      supabase.from("salles").select("id,nom"),
      supabase.from("chambres").select("id,nom"),
    ]).then(([m, h, s, c]) => {
      const carte = new Map<string, string>();
      for (const x of (m.data || []) as { id: string; titre: string }[]) carte.set("maison|" + x.id, x.titre);
      for (const x of (h.data || []) as { id: string; nom: string }[]) carte.set("hotel|" + x.id, x.nom);
      for (const x of (s.data || []) as { id: string; nom: string }[]) carte.set("salle|" + x.id, x.nom);
      for (const x of (c.data || []) as { id: string; nom: string }[]) carte.set("chambre|" + x.id, x.nom);
      setNoms(carte);
    });
  }, []);

  const stats = useMemo(() => {
    const liste = evenements || [];
    const par = (type: string) => liste.filter((e) => e.evenement === type).length;
    const visiteurs = new Set(liste.map((e) => e.visiteur).filter(Boolean)).size;

    const biens = [...compter(liste, (e) => e.bien_type + "|" + e.bien_id)].map(([cle, ev]) => ({
      cle,
      type: ev[0].bien_type,
      vues: ev.filter((e) => e.evenement === "vue_piece").length,
      visiteurs: new Set(ev.map((e) => e.visiteur).filter(Boolean)).size,
      clics: ev.filter((e) => CLICS.has(e.evenement)).length,
      questions: ev.filter((e) => e.evenement === "guide_question").length,
    }));
    biens.sort((a, b) => b.vues - a.vues);

    const pieces = [...compter(liste.filter((e) => e.evenement === "vue_piece"), (e) => e.bien_type + "|" + e.bien_id + "|" + (e.piece || "?"))]
      .map(([cle, ev]) => ({ cle, nombre: ev.length }))
      .sort((a, b) => b.nombre - a.nombre)
      .slice(0, 15);

    const pubs = liste.filter((e) => e.annonceur && (e.evenement === "affichage_pub" || e.evenement === "clic_pub"));
    const annonceurs = [...compter(pubs, (e) => e.annonceur)]
      .map(([nom, ev]) => ({
        nom,
        affichages: ev.filter((e) => e.evenement === "affichage_pub").length,
        clics: ev.filter((e) => e.evenement === "clic_pub").length,
        biens: new Set(ev.map((e) => e.bien_type + "|" + e.bien_id)).size,
      }))
      .sort((a, b) => b.affichages - a.affichages);

    return {
      tuiles: [
        { nom: "Pièces vues", valeur: par("vue_piece") },
        { nom: "Visiteurs uniques", valeur: visiteurs },
        { nom: "Clics sur objets", valeur: par("clic_objet") },
        { nom: "Vidéos lues", valeur: par("clic_video") + par("lecture_youtube") },
        { nom: "Questions au guide IA", valeur: par("guide_question") },
        { nom: "Visites accompagnées", valeur: par("ensemble") },
        { nom: "Vues partagées", valeur: par("partage") },
        { nom: "Visites en casque VR", valeur: par("vr") },
      ],
      biens,
      pieces,
      annonceurs,
      pubs,
    };
  }, [evenements]);

  function nomBien(cle: string): string {
    return noms.get(cle) || cle.split("|")[1];
  }

  // Rapport pour les annonceurs : affichages et clics par publicite.
  function exporterCsv() {
    const lignes = [["Annonceur", "Publicité", "Bien", "Pièce", "Affichages", "Clics", "Taux de clic"]];
    const groupes = compter(stats.pubs, (e) => [e.annonceur, e.repere, e.bien_type + "|" + e.bien_id].join("¤"));
    for (const [, ev] of groupes) {
      const affichages = ev.filter((e) => e.evenement === "affichage_pub").length;
      const clics = ev.filter((e) => e.evenement === "clic_pub").length;
      lignes.push([ev[0].annonceur || "", ev[0].libelle || "", nomBien(ev[0].bien_type + "|" + ev[0].bien_id), ev[0].piece || "", String(affichages), String(clics), pourcentage(clics, affichages)]);
    }
    const csv = "﻿" + lignes.map((l) => l.map((c) => '"' + c.replace(/"/g, '""') + '"').join(";")).join("\r\n");
    const lien = document.createElement("a");
    lien.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    lien.download = "publicites-horizon360-" + jours + "-jours.csv";
    lien.click();
    URL.revokeObjectURL(lien.href);
  }

  return (
    <main className="min-h-screen page-theme px-4 py-10">
      <Link href="/admin/dashboard" className="mb-6 inline-block text-slate-500 hover:text-slate-900">
        ← Retour au tableau de bord
      </Link>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">📊 Visites 360 et publicités</h1>
          <p className="mt-1 text-slate-600">Ce que les visiteurs regardent et touchent dans les visites (les administrateurs ne sont pas comptés).</p>
        </div>
        <div className="flex gap-2">
          {PERIODES.map((p) => (
            <button
              key={p.jours}
              type="button"
              onClick={() => setJours(p.jours)}
              className={
                "rounded-lg px-4 py-2 text-sm font-semibold " +
                (jours === p.jours ? "bg-blue-600 text-white" : "bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50")
              }
            >
              {p.nom}
            </button>
          ))}
        </div>
      </div>

      {erreur && <p className="mt-6 rounded-lg bg-red-50 p-4 text-sm text-red-700 ring-1 ring-red-200">{erreur}</p>}
      {evenements === null && <p className="mt-6 text-slate-500">Chargement...</p>}

      {evenements && !erreur && (
        <>
          <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
            {stats.tuiles.map((tuile) => (
              <div key={tuile.nom} className="rounded-2xl bg-white p-4 text-slate-900 shadow-sm ring-1 ring-slate-200">
                <p className="text-sm text-slate-600">{tuile.nom}</p>
                <p className="mt-1 text-2xl font-bold text-slate-900">{nombre(tuile.valeur)}</p>
              </div>
            ))}
          </div>

          <section className="mt-8 rounded-2xl bg-white p-5 text-slate-900 shadow-sm ring-1 ring-slate-200">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xl font-semibold">Régie publicitaire</h2>
              {stats.annonceurs.length > 0 && (
                <button type="button" onClick={exporterCsv} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700">
                  Exporter le rapport (Excel / CSV)
                </button>
              )}
            </div>
            {stats.annonceurs.length === 0 ? (
              <p className="text-slate-600">
                Aucune publicité sur cette période. Dans l&apos;éditeur de visite 360, renseignez l&apos;« Annonceur » d&apos;une fiche objet, d&apos;un hologramme ou
                d&apos;une vidéo.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="text-slate-500">
                    <tr>
                      <th className="py-2 pr-4 font-semibold">Annonceur</th>
                      <th className="py-2 pr-4 font-semibold">Affichages</th>
                      <th className="py-2 pr-4 font-semibold">Clics</th>
                      <th className="py-2 pr-4 font-semibold">Taux de clic</th>
                      <th className="py-2 font-semibold">Biens</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {stats.annonceurs.map((a) => (
                      <tr key={a.nom}>
                        <td className="py-2 pr-4 font-semibold">{a.nom}</td>
                        <td className="py-2 pr-4">{nombre(a.affichages)}</td>
                        <td className="py-2 pr-4">{nombre(a.clics)}</td>
                        <td className="py-2 pr-4">{pourcentage(a.clics, a.affichages)}</td>
                        <td className="py-2">{a.biens}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <div className="mt-8 grid gap-6 lg:grid-cols-2">
            <section className="rounded-2xl bg-white p-5 text-slate-900 shadow-sm ring-1 ring-slate-200">
              <h2 className="mb-3 text-xl font-semibold">Biens les plus visités</h2>
              {stats.biens.length === 0 ? (
                <p className="text-slate-600">Aucune visite sur cette période.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="text-slate-500">
                      <tr>
                        <th className="py-2 pr-3 font-semibold">Bien</th>
                        <th className="py-2 pr-3 font-semibold">Pièces vues</th>
                        <th className="py-2 pr-3 font-semibold">Visiteurs</th>
                        <th className="py-2 pr-3 font-semibold">Clics</th>
                        <th className="py-2 font-semibold">Questions IA</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {stats.biens.slice(0, 20).map((b) => (
                        <tr key={b.cle}>
                          <td className="py-2 pr-3">
                            <span className="text-xs text-slate-500">{NOMS_TYPES[b.type]} · </span>
                            <span className="font-semibold">{nomBien(b.cle)}</span>
                          </td>
                          <td className="py-2 pr-3">{nombre(b.vues)}</td>
                          <td className="py-2 pr-3">{nombre(b.visiteurs)}</td>
                          <td className="py-2 pr-3">{nombre(b.clics)}</td>
                          <td className="py-2">{nombre(b.questions)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="rounded-2xl bg-white p-5 text-slate-900 shadow-sm ring-1 ring-slate-200">
              <h2 className="mb-3 text-xl font-semibold">Pièces les plus regardées</h2>
              {stats.pieces.length === 0 ? (
                <p className="text-slate-600">Aucune pièce vue sur cette période.</p>
              ) : (
                <ul className="space-y-2 text-sm">
                  {stats.pieces.map((p) => {
                    const [type, id, piece] = p.cle.split("|");
                    const max = stats.pieces[0].nombre;
                    return (
                      <li key={p.cle}>
                        <div className="flex justify-between gap-2">
                          <span>
                            <span className="font-semibold">{piece}</span> <span className="text-slate-500">· {nomBien(type + "|" + id)}</span>
                          </span>
                          <span className="font-semibold">{nombre(p.nombre)}</span>
                        </div>
                        <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100">
                          <div className="h-full rounded-full bg-blue-600" style={{ width: (p.nombre / max) * 100 + "%" }} />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
          {evenements.length >= 20000 && <p className="mt-4 text-xs text-slate-500">Seuls les 20 000 derniers événements de la période sont pris en compte.</p>}
        </>
      )}
    </main>
  );
}
