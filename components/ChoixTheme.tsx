"use client";

import { useEffect, useState } from "react";
import { getTheme, sauvegarderTheme } from "@/lib/store";
import { THEMES } from "@/lib/themes";
import { texteErreur } from "@/lib/erreurs";

// Admin > Parametres : choix du theme du site, avec un apercu miniature de chaque theme.
// Le changement s'applique tout de suite a l'ecran, puis a tout le site pour les visiteurs.
export default function ChoixTheme() {
  const [actuel, setActuel] = useState<string | null>(null);
  const [enCours, setEnCours] = useState<string | null>(null);
  const [message, setMessage] = useState<{ type: "ok" | "erreur"; texte: string } | null>(null);

  useEffect(() => {
    getTheme().then(setActuel);
  }, []);

  async function choisir(id: string) {
    if (id === actuel) return;
    setEnCours(id);
    setMessage(null);
    try {
      await sauvegarderTheme(id);
      document.documentElement.setAttribute("data-theme", id);
      setActuel(id);
      const nom = THEMES.find((t) => t.id === id)?.nom;
      setMessage({ type: "ok", texte: "Thème « " + nom + " » appliqué à tout le site." });
    } catch (e) {
      setMessage({ type: "erreur", texte: texteErreur(e) });
    }
    setEnCours(null);
  }

  return (
    <section className="max-w-4xl space-y-4 rounded-2xl bg-white p-6 text-slate-900 shadow-sm ring-1 ring-slate-200">
      <div>
        <h2 className="text-xl font-semibold">Thème du site</h2>
        <p className="mt-1 text-sm text-slate-500">
          Couleurs du fond des pages, de la barre de menu, du pied de page et des boutons. Changez-le selon la saison ou
          l&apos;événement (Noël, Nouvel An...). Les visiteurs voient le nouveau thème en rechargeant la page.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {THEMES.map((t) => {
          const choisi = actuel === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => choisir(t.id)}
              disabled={!!enCours}
              aria-pressed={choisi}
              className={
                "group overflow-hidden rounded-xl text-left transition disabled:opacity-60 " +
                (choisi ? "ring-4 ring-blue-600" : "ring-1 ring-slate-200 hover:ring-2 hover:ring-slate-400")
              }
            >
              {/* Apercu : barre de menu, fond, carte blanche et bouton */}
              <div className="h-24" style={{ background: t.apercu.fond }}>
                <div className="flex h-5 items-center gap-1 px-2" style={{ background: t.apercu.nav }}>
                  <span className="h-1.5 w-6 rounded-full bg-white/70" />
                  <span className="ml-auto h-1.5 w-3 rounded-full bg-white/50" />
                  <span className="h-1.5 w-3 rounded-full bg-white/50" />
                </div>
                <div className="m-2 rounded-md bg-white p-2 shadow-sm">
                  <span className="block h-1.5 w-3/4 rounded-full bg-slate-300" />
                  <span className="mt-1 block h-1.5 w-1/2 rounded-full bg-slate-200" />
                  <span className="mt-2 block h-3 w-10 rounded" style={{ background: t.apercu.accent }} />
                </div>
              </div>
              <div className="bg-white p-3">
                <p className="flex items-center gap-1 font-semibold">
                  {t.nom}
                  {t.decoration === "neige" && <span aria-hidden="true">❄</span>}
                  {choisi && <span className="ml-auto text-xs font-bold text-blue-600">✓ Actif</span>}
                  {enCours === t.id && <span className="ml-auto h-3 w-3 animate-spin rounded-full border-2 border-slate-400 border-t-transparent" />}
                </p>
                <p className="mt-0.5 text-xs text-slate-500">{t.description}</p>
              </div>
            </button>
          );
        })}
      </div>

      {message && (
        <p className={"rounded-lg px-3 py-2 text-sm " + (message.type === "ok" ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700")}>
          {message.texte}
        </p>
      )}
    </section>
  );
}
