"use client";

import { useEffect, useState } from "react";
import { getReglagesSite, sauvegarderHotelsVisibles } from "@/lib/store";
import { texteErreur } from "@/lib/erreurs";

// Admin > Parametres (administrateur principal) : afficher ou masquer la section Hotels.
// Masquee : menu, accueil, pied de page, recherche et pages /hotels, /chambres disparaissent
// pour les visiteurs. L'administration des hotels et des chambres reste accessible.
export default function InterrupteurHotels() {
  const [visibles, setVisibles] = useState<boolean | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [message, setMessage] = useState<{ type: "ok" | "erreur"; texte: string } | null>(null);

  useEffect(() => {
    getReglagesSite().then((r) => setVisibles(r.hotelsVisibles));
  }, []);

  async function basculer() {
    if (visibles === null) return;
    const suivant = !visibles;
    if (!confirm(suivant ? "Afficher la section Hôtels à tous les visiteurs ?" : "Masquer la section Hôtels aux visiteurs ?")) return;
    setEnCours(true);
    setMessage(null);
    try {
      await sauvegarderHotelsVisibles(suivant);
      setVisibles(suivant);
      setMessage({
        type: "ok",
        texte: suivant
          ? "Section Hôtels affichée : les visiteurs la voient maintenant (menu, accueil, recherche)."
          : "Section Hôtels masquée : les visiteurs ne la voient plus. Vous pouvez toujours gérer les hôtels ici.",
      });
    } catch (e) {
      setMessage({ type: "erreur", texte: texteErreur(e) });
    }
    setEnCours(false);
  }

  return (
    <section className="max-w-4xl rounded-2xl bg-white p-6 text-slate-900 shadow-sm ring-1 ring-slate-200">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="max-w-xl">
          <h2 className="text-xl font-semibold">🏨 Section Hôtels</h2>
          <p className="mt-1 text-sm text-slate-500">
            Affichez ou masquez les hôtels et leurs chambres pour les visiteurs du site et de l&apos;application. Quand
            la section est masquée, vous pouvez toujours préparer les hôtels dans l&apos;administration.
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={!!visibles}
          onClick={basculer}
          disabled={visibles === null || enCours}
          className="flex items-center gap-3 rounded-full py-1 pl-1 pr-4 font-semibold disabled:opacity-50"
        >
          <span className={"relative h-8 w-14 rounded-full transition " + (visibles ? "bg-emerald-600" : "bg-slate-300")}>
            <span className={"absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all " + (visibles ? "left-7" : "left-1")} />
          </span>
          <span className={visibles ? "text-emerald-700" : "text-slate-600"}>
            {visibles === null ? "Chargement..." : visibles ? "Visible par les visiteurs" : "Masquée aux visiteurs"}
          </span>
        </button>
      </div>
      {message && (
        <p className={"mt-4 rounded-lg px-3 py-2 text-sm " + (message.type === "ok" ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700")}>
          {message.texte}
        </p>
      )}
    </section>
  );
}
