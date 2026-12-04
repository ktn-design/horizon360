"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { getImmeubleParId, sauvegarderImmeuble } from "@/lib/store";
import EditeurVisite360 from "@/components/EditeurVisite360";
import { texteErreur } from "@/lib/erreurs";
import { EtapeChantier, Immeuble, Panorama360 } from "@/types";

function aujourdhui(): string {
  return new Date().toISOString().slice(0, 10);
}

// Suivi du chantier d'un immeuble : etapes datees, chacune avec ses photos 360.
export default function ChantierPage({ params }: { params: Promise<{ id: string; immeubleId: string }> }) {
  const { id: societeId, immeubleId } = use(params);
  const [immeuble, setImmeuble] = useState<Immeuble | null>(null);
  const [etapes, setEtapes] = useState<EtapeChantier[]>([]);
  const [active, setActive] = useState<string | null>(null);
  const [charge, setCharge] = useState(false);
  const [etat, setEtat] = useState<{ type: "ok" | "erreur"; texte: string } | null>(null);

  useEffect(() => {
    getImmeubleParId(immeubleId).then((im) => {
      if (im) {
        setImmeuble(im);
        setEtapes(im.chantier || []);
      }
      setCharge(true);
    });
  }, [immeubleId]);

  async function enregistrer(nouvelles: EtapeChantier[]) {
    setEtapes(nouvelles);
    if (!immeuble) return;
    try {
      // Seul le chantier change : maquette et reperes ne sont pas renvoyes.
      await sauvegarderImmeuble({ ...immeuble, chantier: nouvelles, maquette3dUrl: undefined, reperesMaquette: undefined });
      setEtat({ type: "ok", texte: "Enregistré." });
    } catch (err) {
      setEtat({ type: "erreur", texte: texteErreur(err) });
    }
  }

  function ajouterEtape() {
    const titre = prompt("Titre de l'étape (ex. Fondations, Gros œuvre, Toiture, Finitions)");
    if (!titre?.trim()) return;
    const etape: EtapeChantier = { id: Date.now().toString(36), titre: titre.trim(), date: aujourdhui(), panoramas: [] };
    enregistrer([...etapes, etape]);
    setActive(etape.id);
  }

  function modifier(id: string, modif: Partial<EtapeChantier>) {
    enregistrer(etapes.map((e) => (e.id === id ? { ...e, ...modif } : e)));
  }

  function supprimer(id: string) {
    if (!confirm("Supprimer cette étape et ses photos 360 ?")) return;
    enregistrer(etapes.filter((e) => e.id !== id));
    if (active === id) setActive(null);
  }

  if (!charge) return null;
  if (!immeuble) return <p className="p-10">Immeuble introuvable.</p>;

  const triees = [...etapes].sort((a, b) => b.date.localeCompare(a.date));
  const etapeActive = etapes.find((e) => e.id === active);

  return (
    <main className="min-h-screen page-theme px-4 py-10">
      <Link href={"/admin/societes/" + societeId + "/immeubles/" + immeubleId} className="mb-6 inline-block text-slate-500 hover:text-slate-900">
        ← Retour à {immeuble.nom}
      </Link>
      <h1 className="text-3xl font-bold">🏗️ Suivi du chantier : {immeuble.nom}</h1>
      <p className="mt-1 max-w-3xl text-slate-600">
        Ajoutez une étape à chaque avancée des travaux, avec ses photos 360. Les acheteurs (même à l&apos;étranger) suivent la construction depuis la page
        de l&apos;immeuble.
      </p>
      {etat && (
        <p className={"mt-4 inline-block rounded-lg px-3 py-2 text-sm " + (etat.type === "ok" ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700")}>{etat.texte}</p>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-[320px_1fr]">
        <div className="space-y-3">
          <button type="button" onClick={ajouterEtape} className="w-full rounded-xl bg-blue-600 px-4 py-3 font-semibold text-white hover:bg-blue-700">
            + Ajouter une étape
          </button>
          {triees.map((e) => (
            <button
              key={e.id}
              type="button"
              onClick={() => setActive(e.id)}
              className={
                "block w-full rounded-xl p-4 text-left ring-1 " +
                (e.id === active ? "bg-blue-50 text-slate-900 ring-blue-400" : "bg-white text-slate-900 ring-slate-200 hover:ring-slate-300")
              }
            >
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{new Date(e.date + "T12:00:00").toLocaleDateString("fr-FR", { dateStyle: "long" })}</p>
              <p className="font-semibold text-slate-900">{e.titre}</p>
              <p className="text-sm text-slate-600">
                {e.avancement !== undefined ? e.avancement + " % · " : ""}
                {e.panoramas.length} photo(s) 360
              </p>
            </button>
          ))}
          {etapes.length === 0 && <p className="rounded-xl bg-white p-4 text-slate-600 ring-1 ring-slate-200">Aucune étape pour l&apos;instant.</p>}
        </div>

        {etapeActive ? (
          <div className="space-y-4">
            <div className="space-y-4 rounded-xl bg-white p-6 text-slate-900 shadow-sm ring-1 ring-slate-200">
              <div className="grid gap-4 sm:grid-cols-[1fr_180px_140px]">
                <label className="block text-sm">
                  <span className="mb-1 block font-semibold text-slate-700">Titre</span>
                  <input key={"t" + etapeActive.id} defaultValue={etapeActive.titre} onBlur={(e) => e.target.value.trim() && modifier(etapeActive.id, { titre: e.target.value.trim() })} className="input" />
                </label>
                <label className="block text-sm">
                  <span className="mb-1 block font-semibold text-slate-700">Date</span>
                  <input key={"d" + etapeActive.id} type="date" defaultValue={etapeActive.date} onBlur={(e) => e.target.value && modifier(etapeActive.id, { date: e.target.value })} className="input" />
                </label>
                <label className="block text-sm">
                  <span className="mb-1 block font-semibold text-slate-700">Avancement (%)</span>
                  <input
                    key={"a" + etapeActive.id}
                    type="number"
                    min={0}
                    max={100}
                    defaultValue={etapeActive.avancement ?? ""}
                    onBlur={(e) => modifier(etapeActive.id, { avancement: e.target.value === "" ? undefined : Math.max(0, Math.min(100, Number(e.target.value))) })}
                    className="input"
                  />
                </label>
              </div>
              <label className="block text-sm">
                <span className="mb-1 block font-semibold text-slate-700">Commentaire (facultatif)</span>
                <textarea
                  key={"c" + etapeActive.id}
                  defaultValue={etapeActive.commentaire || ""}
                  onBlur={(e) => modifier(etapeActive.id, { commentaire: e.target.value.trim() || undefined })}
                  className="input"
                  maxLength={1000}
                  placeholder="Ex. Le 3e étage est coulé, début de la toiture le mois prochain."
                />
              </label>
              <button type="button" onClick={() => supprimer(etapeActive.id)} className="rounded-lg bg-red-50 px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-100">
                Supprimer cette étape
              </button>
            </div>
            <EditeurVisite360
              key={etapeActive.id}
              panoramas={etapeActive.panoramas}
              onChange={(panoramas: Panorama360[]) => modifier(etapeActive.id, { panoramas })}
            />
          </div>
        ) : (
          <p className="rounded-xl bg-white p-6 text-slate-600 ring-1 ring-slate-200">Choisissez une étape à gauche, ou ajoutez-en une.</p>
        )}
      </div>
    </main>
  );
}
