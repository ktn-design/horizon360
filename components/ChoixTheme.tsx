"use client";

import { useEffect, useRef, useState } from "react";
import { getTheme, sauvegarderTheme } from "@/lib/store";
import { THEMES, themeParId } from "@/lib/themes";
import { texteErreur } from "@/lib/erreurs";

function appliquerSurCetEcran(id: string) {
  document.documentElement.setAttribute("data-theme", id);
}

// Admin > Parametres : choix du theme du site.
// 1. Un clic sur un theme = APERCU, seulement sur l'ecran de l'administrateur.
// 2. « Enregistrer ce theme » = le theme devient celui du site pour tous les visiteurs.
// En quittant la page sans enregistrer, l'ecran revient au theme enregistre.
export default function ChoixTheme() {
  const [enregistre, setEnregistre] = useState<string | null>(null);
  const [apercu, setApercu] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [message, setMessage] = useState<{ type: "ok" | "erreur"; texte: string } | null>(null);
  const enregistreRef = useRef<string | null>(null);

  useEffect(() => {
    getTheme().then((id) => {
      enregistreRef.current = id;
      setEnregistre(id);
      setApercu(id);
    });
    // Quitter la page sans enregistrer : on remet le theme enregistre.
    return () => {
      if (enregistreRef.current) appliquerSurCetEcran(enregistreRef.current);
    };
  }, []);

  function essayer(id: string) {
    setMessage(null);
    setApercu(id);
    appliquerSurCetEcran(id);
  }

  function annuler() {
    if (!enregistre) return;
    essayer(enregistre);
  }

  async function enregistrer() {
    if (!apercu || apercu === enregistre) return;
    setEnCours(true);
    setMessage(null);
    try {
      await sauvegarderTheme(apercu);
      enregistreRef.current = apercu;
      setEnregistre(apercu);
      setMessage({ type: "ok", texte: "Thème « " + themeParId(apercu).nom + " » enregistré : les visiteurs le voient maintenant." });
    } catch (e) {
      setMessage({ type: "erreur", texte: texteErreur(e) });
    }
    setEnCours(false);
  }

  const modifie = !!apercu && !!enregistre && apercu !== enregistre;

  return (
    <section className="max-w-4xl space-y-4 rounded-2xl bg-white p-6 text-slate-900 shadow-sm ring-1 ring-slate-200">
      <div>
        <h2 className="text-xl font-semibold">Thème du site</h2>
        <p className="mt-1 text-sm text-slate-500">
          Cliquez sur un thème pour l&apos;essayer : vous seul le voyez. Cliquez ensuite sur « Enregistrer ce thème » pour
          l&apos;appliquer à tout le site.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        {THEMES.map((t) => {
          const enApercu = apercu === t.id;
          const estEnregistre = enregistre === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => essayer(t.id)}
              disabled={enCours || !enregistre}
              aria-pressed={enApercu}
              className={
                "group overflow-hidden rounded-xl text-left transition disabled:opacity-60 " +
                (enApercu ? "ring-4 ring-blue-600" : "ring-1 ring-slate-200 hover:ring-2 hover:ring-slate-400")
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
                  {t.embleme === "sapin" && <span aria-hidden="true">🎄</span>}
                  {t.embleme === "drapeau_rdc" && <span aria-hidden="true">🇨🇩</span>}
                </p>
                <p className="mt-0.5 text-xs text-slate-500">{t.description}</p>
                {estEnregistre && <p className="mt-1 text-xs font-bold text-emerald-700">✓ Thème actuel du site</p>}
                {enApercu && !estEnregistre && <p className="mt-1 text-xs font-bold text-blue-600">👁 En aperçu</p>}
              </div>
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4">
        <button
          type="button"
          onClick={enregistrer}
          disabled={!modifie || enCours}
          className="rounded-lg bg-blue-600 px-6 py-3 font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {enCours ? "Enregistrement..." : modifie ? "Enregistrer ce thème (" + themeParId(apercu).nom + ")" : "Enregistrer ce thème"}
        </button>
        {modifie && (
          <button type="button" onClick={annuler} disabled={enCours} className="rounded-lg bg-slate-100 px-5 py-3 font-semibold text-slate-700 hover:bg-slate-200">
            Annuler l&apos;aperçu
          </button>
        )}
        {modifie && (
          <span className="text-sm text-amber-700">
            Aperçu seulement : les visiteurs voient toujours « {themeParId(enregistre).nom} ».
          </span>
        )}
      </div>

      {message && (
        <p className={"rounded-lg px-3 py-2 text-sm " + (message.type === "ok" ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700")}>
          {message.texte}
        </p>
      )}
    </section>
  );
}
