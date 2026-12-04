"use client";

import { useState } from "react";
import { uploaderPhoto } from "@/lib/imageUtils";
import { PAGES_FOND } from "@/lib/fondsPages";
import { texteErreur } from "@/lib/erreurs";
import { ImageFond } from "@/types";

// Admin > Parametres : images de fond qui defilent sur chaque page du site.
// Chaque image peut porter une petite publicite (texte + lien), affichee en bas a gauche.
export default function EditeurFondsPages({
  valeur,
  onChange,
}: {
  valeur: Record<string, ImageFond[]>;
  onChange: (v: Record<string, ImageFond[]>) => void;
}) {
  const [page, setPage] = useState<string>(PAGES_FOND[0].id);
  const [envoi, setEnvoi] = useState(false);
  const images = valeur[page] || [];

  function changerImages(liste: ImageFond[]) {
    onChange({ ...valeur, [page]: liste });
  }

  function modifier(i: number, champ: "legende" | "lien", texte: string) {
    changerImages(images.map((img, j) => (j === i ? { ...img, [champ]: texte || undefined } : img)));
  }

  function deplacer(i: number, sens: -1 | 1) {
    const j = i + sens;
    if (j < 0 || j >= images.length) return;
    const copie = [...images];
    [copie[i], copie[j]] = [copie[j], copie[i]];
    changerImages(copie);
  }

  async function ajouter(e: React.ChangeEvent<HTMLInputElement>) {
    const fichiers = Array.from(e.target.files || []);
    e.target.value = "";
    if (fichiers.length === 0) return;
    setEnvoi(true);
    const nouvelles: ImageFond[] = [];
    for (const f of fichiers) {
      try {
        nouvelles.push({ url: await uploaderPhoto(f) });
      } catch (err) {
        alert(texteErreur(err));
      }
    }
    changerImages([...images, ...nouvelles]);
    setEnvoi(false);
  }

  return (
    <section className="space-y-5 rounded-2xl bg-white p-6 text-slate-900 shadow-sm ring-1 ring-slate-200">
      <div>
        <h2 className="text-xl font-semibold">Fonds des pages (publicité)</h2>
        <p className="mt-1 text-sm text-slate-500">
          Les images choisies défilent en fond de la page, toutes les 6 secondes. Ajoutez un texte et un lien pour en
          faire une publicité (ex. : un hôtel partenaire) : une petite étiquette « Publicité » cliquable apparaît.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {PAGES_FOND.map((p) => {
          const nb = (valeur[p.id] || []).length;
          const actif = p.id === page;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => setPage(p.id)}
              className={
                "rounded-full px-3 py-1.5 text-sm font-medium transition " +
                (actif ? "bg-blue-600 text-white shadow" : "bg-slate-100 text-slate-700 hover:bg-slate-200")
              }
            >
              {p.nom}
              <span className={"ml-1.5 rounded-full px-1.5 text-xs " + (actif ? "bg-white/25" : "bg-white text-slate-500")}>{nb}</span>
            </button>
          );
        })}
      </div>

      <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-sm font-medium text-slate-600 hover:border-blue-500 hover:text-blue-600">
        <input type="file" accept="image/*" multiple onChange={ajouter} disabled={envoi} className="sr-only" />
        {envoi ? "Envoi des images..." : "＋ Ajouter des images pour « " + PAGES_FOND.find((p) => p.id === page)?.nom + " »"}
      </label>

      {images.length === 0 ? (
        <p className="text-sm text-slate-500">Aucune image : la page garde son fond uni.</p>
      ) : (
        <ul className="space-y-3">
          {images.map((img, i) => (
            <li key={img.url + i} className="flex flex-col gap-3 rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200 sm:flex-row">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={img.url} alt="" className="h-24 w-full rounded-lg object-cover sm:w-40" />
              <div className="grid flex-1 gap-2 sm:grid-cols-2">
                <div>
                  <label className="label text-slate-600">Texte de la publicité (facultatif)</label>
                  <input value={img.legende || ""} onChange={(e) => modifier(i, "legende", e.target.value)} placeholder="Ex. : Hôtel Ihusi, -20 % ce mois" className="input" />
                </div>
                <div>
                  <label className="label text-slate-600">Lien (facultatif)</label>
                  <input value={img.lien || ""} onChange={(e) => modifier(i, "lien", e.target.value)} placeholder="https://... ou /hotels/..." className="input" />
                </div>
              </div>
              <div className="flex gap-1 sm:flex-col">
                <button type="button" onClick={() => deplacer(i, -1)} disabled={i === 0} className="rounded-lg bg-white px-3 py-1 text-slate-700 ring-1 ring-slate-200 disabled:opacity-30" aria-label="Monter">↑</button>
                <button type="button" onClick={() => deplacer(i, 1)} disabled={i === images.length - 1} className="rounded-lg bg-white px-3 py-1 text-slate-700 ring-1 ring-slate-200 disabled:opacity-30" aria-label="Descendre">↓</button>
                <button type="button" onClick={() => changerImages(images.filter((_, j) => j !== i))} className="rounded-lg bg-red-50 px-3 py-1 text-red-700 ring-1 ring-red-200 hover:bg-red-100" aria-label="Supprimer">✕</button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-slate-500">N&apos;oubliez pas « Enregistrer les paramètres » en bas de la page.</p>
    </section>
  );
}
