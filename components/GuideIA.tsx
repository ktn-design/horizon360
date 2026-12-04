"use client";

import { useEffect, useRef, useState } from "react";
import { useLanguage } from "@/lib/LanguageContext";
import { noterEvenement } from "@/lib/statsVisite";

export interface BienGuide {
  type: "maison" | "hotel" | "salle" | "chambre";
  id: string;
}

interface Echange {
  role: "user" | "model";
  texte: string;
}

// Guide IA de la visite : le visiteur pose ses questions sur le bien (app/api/guide-visite).
export default function GuideIA({ bien, piece, ouvert, onFermer }: { bien: BienGuide; piece?: string; ouvert: boolean; onFermer: () => void }) {
  const { t, langue } = useLanguage();
  const [echanges, setEchanges] = useState<Echange[]>([]);
  const [question, setQuestion] = useState("");
  const [attente, setAttente] = useState(false);
  const listeRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    listeRef.current?.scrollTo({ top: listeRef.current.scrollHeight, behavior: "smooth" });
  }, [echanges, attente]);

  async function demander(texte: string) {
    const q = texte.trim();
    if (!q || attente) return;
    noterEvenement(bien, "guide_question");
    const historique = echanges;
    setEchanges([...historique, { role: "user", texte: q }]);
    setQuestion("");
    setAttente(true);
    try {
      const reponse = await fetch("/api/guide-visite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: bien.type, id: bien.id, question: q, langue, piece, historique }),
      });
      const data = await reponse.json();
      setEchanges((e) => [...e, { role: "model", texte: data.reponse || data.erreur || t("guide_erreur") }]);
    } catch {
      setEchanges((e) => [...e, { role: "model", texte: t("guide_erreur") }]);
    }
    setAttente(false);
  }

  if (!ouvert) return null;

  return (
    <div className="h360-guide" role="dialog" aria-label={t("guide_titre")}>
      <style>{STYLES}</style>
      <div className="h360-guide-entete">
        <p className="h360-guide-titre">✨ {t("guide_titre")}</p>
        <button type="button" onClick={onFermer} className="h360-ens-quitter" aria-label={t("visite_fermer")}>
          ×
        </button>
      </div>
      <div ref={listeRef} className="h360-guide-messages">
        <p className="h360-guide-bulle h360-guide-bulle-guide">{t("guide_accueil")}</p>
        {echanges.map((e, i) => (
          <p key={i} className={"h360-guide-bulle " + (e.role === "user" ? "h360-guide-bulle-moi" : "h360-guide-bulle-guide")}>
            {e.texte}
          </p>
        ))}
        {attente && <p className="h360-guide-bulle h360-guide-bulle-guide h360-guide-attente">{t("guide_reflexion")}</p>}
        {echanges.length === 0 && (
          <div className="h360-guide-suggestions">
            {(["guide_suggestion_1", "guide_suggestion_2", "guide_suggestion_3"] as const).map((cle) => (
              <button key={cle} type="button" onClick={() => demander(t(cle))} className="h360-guide-suggestion">
                {t(cle)}
              </button>
            ))}
          </div>
        )}
      </div>
      <form
        className="h360-ens-saisie"
        onSubmit={(e) => {
          e.preventDefault();
          demander(question);
        }}
      >
        <input value={question} onChange={(e) => setQuestion(e.target.value)} placeholder={t("guide_ecrire")} maxLength={500} className="input" />
        <button type="submit" disabled={attente || !question.trim()} className="h360-ens-bouton-fort">
          {t("ensemble_envoyer")}
        </button>
      </form>
      <p className="h360-guide-mention">{t("guide_mention")}</p>
    </div>
  );
}

const STYLES = `
.h360-guide {
  position: absolute; right: 16px; bottom: calc(118px + env(safe-area-inset-bottom)); z-index: 27;
  display: flex; flex-direction: column; width: min(360px, calc(100% - 32px)); max-height: min(62vh, 540px);
  border-radius: 16px; background: rgba(15, 23, 42, .92); border: 1px solid rgba(255, 255, 255, .18); color: #fff;
  backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px); box-shadow: 0 14px 40px rgba(0, 0, 0, .45);
  font-family: var(--font-geist-sans), system-ui, sans-serif; overflow: hidden;
}
.h360-guide-entete { display: flex; align-items: center; justify-content: space-between; padding: 10px 10px 10px 14px; border-bottom: 1px solid rgba(255, 255, 255, .1); }
.h360-guide-titre { font-size: 14px; font-weight: 700; color: #fff; }
.h360-guide-messages { flex: 1; overflow-y: auto; padding: 12px; display: flex; flex-direction: column; gap: 8px; min-height: 120px; }
.h360-guide-bulle { max-width: 88%; padding: 8px 12px; border-radius: 14px; font-size: 14px; line-height: 1.45; white-space: pre-line; }
.h360-guide-bulle-guide { align-self: flex-start; background: rgba(255, 255, 255, .12); color: #fff; border-bottom-left-radius: 4px; }
.h360-guide-bulle-moi { align-self: flex-end; background: #fff; color: #0f172a; border-bottom-right-radius: 4px; }
.h360-guide-attente { opacity: .75; font-style: italic; }
.h360-guide-suggestions { display: flex; flex-wrap: wrap; gap: 6px; }
.h360-guide-suggestion { padding: 6px 12px; border-radius: 999px; background: transparent; border: 1px solid rgba(255, 255, 255, .4); color: #fff; font-size: 12px; cursor: pointer; }
.h360-guide-suggestion:hover { background: rgba(255, 255, 255, .15); }
.h360-guide-mention { padding: 0 12px 10px; font-size: 10px; color: rgba(255, 255, 255, .6); }
`;
