"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/lib/AuthContext";
import { useLanguage } from "@/lib/LanguageContext";
import { ajouterFavori, estFavori, retirerFavori, TypeBienFavori } from "@/lib/espaceClient";
import ModalConnexion from "./ModalConnexion";

// Coeur « epingler » d'une maison, d'un hotel ou d'une salle. Pas connecte : la fenetre
// de connexion s'ouvre, puis le bien est epingle des que le client est connecte.
export default function BoutonFavori({ typeBien, bienId, className = "" }: { typeBien: TypeBienFavori; bienId: string; className?: string }) {
  const { user } = useAuth();
  const { t } = useLanguage();
  const [favori, setFavori] = useState(false);
  const [enCours, setEnCours] = useState(false);
  const [afficherConnexion, setAfficherConnexion] = useState(false);
  const [aEpinglerApresConnexion, setAEpinglerApresConnexion] = useState(false);

  useEffect(() => {
    if (!user) return;
    let actif = true;
    estFavori(typeBien, bienId).then((oui) => {
      if (!actif) return;
      setFavori(oui);
      if (aEpinglerApresConnexion && !oui) {
        setAEpinglerApresConnexion(false);
        ajouterFavori(typeBien, bienId).then(() => actif && setFavori(true)).catch(() => {});
      }
    });
    return () => {
      actif = false;
    };
    // aEpinglerApresConnexion lu volontairement au moment ou l'utilisateur change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, typeBien, bienId]);

  async function basculer() {
    if (!user) {
      setAEpinglerApresConnexion(true);
      setAfficherConnexion(true);
      return;
    }
    setEnCours(true);
    const avant = favori;
    setFavori(!avant);
    try {
      if (avant) await retirerFavori(typeBien, bienId);
      else await ajouterFavori(typeBien, bienId);
    } catch {
      setFavori(avant);
    }
    setEnCours(false);
  }

  // Deconnecte : jamais affiche comme favori (meme si l'etat garde la derniere valeur).
  const epingle = favori && !!user;
  const libelle = epingle ? t("ec_favori_retirer") : t("ec_favori_ajouter");

  return (
    <>
      <button
        type="button"
        onClick={basculer}
        disabled={enCours}
        aria-pressed={epingle}
        aria-label={libelle}
        title={libelle}
        className={
          "flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition disabled:opacity-60 " +
          (epingle ? "bg-rose-600 text-white hover:bg-rose-700" : "bg-white shadow-sm ring-1 ring-slate-200 text-slate-700 hover:bg-slate-100") +
          " " + className
        }
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true" fill={epingle ? "currentColor" : "none"} stroke="currentColor" strokeWidth={2}>
          <path strokeLinejoin="round" d="M12 20.5s-7.5-4.6-9.3-9.2C1.4 8 3.5 4.5 7 4.5c2 0 3.6 1.1 5 3 1.4-1.9 3-3 5-3 3.5 0 5.6 3.5 4.3 6.8-1.8 4.6-9.3 9.2-9.3 9.2z" />
        </svg>
        <span>{libelle}</span>
      </button>
      {afficherConnexion && (
        <ModalConnexion
          onFerme={() => {
            setAfficherConnexion(false);
          }}
        />
      )}
    </>
  );
}
