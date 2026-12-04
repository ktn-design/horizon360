"use client";

import { useEffect, useState } from "react";
import { creerReservation, getReservationsParBien, getSalleParId, Reservation } from "@/lib/store";
import { useAuth } from "@/lib/AuthContext";
import { useLanguage } from "@/lib/LanguageContext";
import { creneauSalleDisponible } from "@/lib/disponibilite";
import ModalConnexion from "./ModalConnexion";
import Calendrier, { aujourdhuiCle, EtatJour } from "./Calendrier";
import ChoixExtras from "./ChoixExtras";
import { Extra } from "@/types";
import { calculerExtras, extraParPersonne } from "@/lib/prix";
import { PAIEMENT_EN_LIGNE_ACTIF } from "@/lib/fonctionnalites";

interface ReservationSalleProps {
  salleId: string;
}

export default function ReservationSalle({ salleId }: ReservationSalleProps) {
  const { user } = useAuth();
  const { t, langue } = useLanguage();
  const [afficherConnexion, setAfficherConnexion] = useState(false);
  const [date, setDate] = useState("");
  const [creneau, setCreneau] = useState("matin");
  const [nom, setNom] = useState("");
  const [email, setEmail] = useState("");
  const [telephone, setTelephone] = useState("");
  const [message, setMessage] = useState("");
  const [reservationsExistantes, setReservationsExistantes] = useState<Reservation[]>([]);
  const [prixSalle, setPrixSalle] = useState(0);
  const [extrasSalle, setExtrasSalle] = useState<Extra[]>([]);
  const [extrasIds, setExtrasIds] = useState<string[]>([]);
  const [nombrePersonnes, setNombrePersonnes] = useState(1);
  const [modePaiement, setModePaiement] = useState<"carte" | "sur_place">(PAIEMENT_EN_LIGNE_ACTIF ? "carte" : "sur_place");
  const [envoye, setEnvoye] = useState(false);
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState("");

  useEffect(() => {
    async function charger() {
      const [res, salle] = await Promise.all([getReservationsParBien(salleId), getSalleParId(salleId)]);
      setReservationsExistantes(res);
      setPrixSalle(salle?.prix || 0);
      setExtrasSalle(salle?.extras || []);
    }
    charger();
  }, [salleId]);

  useEffect(() => {
    if (user?.email) {
      setEmail(user.email);
    }
  }, [user]);

  const cleSauvegarde = "resa_form_salle_" + salleId;

  // Restaure le formulaire si l'utilisateur revient sur la page (ex: apres une connexion Google,
  // qui recharge completement le navigateur et effacerait sinon tout ce qui a ete tape).
  useEffect(() => {
    try {
      const sauvegarde = sessionStorage.getItem(cleSauvegarde);
      if (!sauvegarde) return;
      const d = JSON.parse(sauvegarde);
      if (d.date) setDate(d.date);
      if (d.creneau) setCreneau(d.creneau);
      if (d.nom) setNom(d.nom);
      if (d.telephone) setTelephone(d.telephone);
      if (d.message) setMessage(d.message);
      if (d.modePaiement && (PAIEMENT_EN_LIGNE_ACTIF || d.modePaiement !== "carte")) setModePaiement(d.modePaiement);
      if (Array.isArray(d.extrasIds)) setExtrasIds(d.extrasIds);
      if (d.nombrePersonnes) setNombrePersonnes(d.nombrePersonnes);
    } catch {
      // sessionStorage indisponible ou donnees corrompues : pas grave, on repart d'un formulaire vide
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cleSauvegarde]);

  useEffect(() => {
    try {
      sessionStorage.setItem(cleSauvegarde, JSON.stringify({ date, creneau, nom, telephone, message, modePaiement, extrasIds, nombrePersonnes }));
    } catch {
      // pas grave si sessionStorage n'est pas disponible (navigation privee, etc.)
    }
  }, [cleSauvegarde, date, creneau, nom, telephone, message, modePaiement, extrasIds, nombrePersonnes]);

  // Une salle se reserve pour une journee : nuits = 1 dans le calcul des extras.
  const { lignes: lignesExtras, total: totalExtras } = calculerExtras(extrasSalle, extrasIds, 1, nombrePersonnes);
  const montant = prixSalle + totalExtras;
  const nombrePersonnesUtile = lignesExtras.some(extraParPersonne) ? nombrePersonnes : undefined;

  const creneauxPrisPourDate = reservationsExistantes.filter((r) => r.dateDebut === date).map((r) => r.creneau);
  const journeeIndisponible = creneauxPrisPourDate.includes("journee");
  const matinPris = creneauxPrisPourDate.includes("matin") || journeeIndisponible;
  const apresMidiPris = creneauxPrisPourDate.includes("apres_midi") || journeeIndisponible;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErreur("");

    if (!user) {
      setAfficherConnexion(true);
      return;
    }

    if (!date) {
      setErreur(t("resa_choisir_date"));
      return;
    }

    if (creneau === "matin" && matinPris) {
      setErreur(t("resa_matin_pris"));
      return;
    }
    if (creneau === "apres_midi" && apresMidiPris) {
      setErreur(t("resa_apres_midi_pris"));
      return;
    }
    if (creneau === "journee" && (matinPris || apresMidiPris)) {
      setErreur(t("resa_date_pas_libre"));
      return;
    }

    if (!creneauSalleDisponible(reservationsExistantes, date, creneau)) {
      setErreur(t("resa_date_pas_libre"));
      return;
    }

    setEnCours(true);

    if (modePaiement === "carte") {
      try {
        const reponse = await fetch("/api/creer-paiement", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            typeBien: "salle",
            bienId: salleId,
            nomClient: nom,
            emailClient: email,
            telephoneClient: telephone,
            dateDebut: date,
            dateFin: date,
            creneau,
            message,
            extrasIds: lignesExtras.map((l) => l.id),
            nombrePersonnes: nombrePersonnesUtile,
          }),
        });
        const data = await reponse.json();
        if (data.url) {
          window.location.href = data.url;
          return;
        }
        setErreur(t("resa_erreur_paiement"));
      } catch (err) {
        setErreur(t("resa_erreur_paiement"));
      }
      setEnCours(false);
      return;
    }

    try {
      await creerReservation({
        typeBien: "salle",
        bienId: salleId,
        nomClient: nom,
        emailClient: email,
        telephoneClient: telephone,
        dateDebut: date,
        dateFin: date,
        creneau,
        message,
        montant,
        extras: lignesExtras,
        nombrePersonnes: nombrePersonnesUtile,
      });
      setEnvoye(true);
      try {
        sessionStorage.removeItem(cleSauvegarde);
      } catch {}
    } catch (err) {
      setErreur(t("resa_erreur"));
    }
    setEnCours(false);
  }

  if (envoye) {
    return (
      <div className="rounded-xl bg-slate-800 p-6">
        <p className="text-lg font-semibold text-emerald-400">{t("resa_envoyee_titre")}</p>
        <p className="mt-2 text-slate-300">{t("resa_envoyee_texte")}</p>
      </div>
    );
  }

  // Jour complet si la journee est prise ou si matin ET apres-midi sont pris ; partiel si un seul.
  function etatJourSalle(jour: string): EtatJour {
    const matin = creneauSalleDisponible(reservationsExistantes, jour, "matin");
    const apresMidi = creneauSalleDisponible(reservationsExistantes, jour, "apres_midi");
    if (!matin && !apresMidi) return "complet";
    if (!matin || !apresMidi) return "partiel";
    return "libre";
  }

  return (
    <div className="rounded-xl bg-slate-800 p-6">
      <h3 className="mb-4 text-lg font-semibold">{t("resa_titre_salle")}</h3>

      {!user && (
        <p className="mb-4 rounded-lg bg-slate-700 p-3 text-sm text-slate-300">
          {t("resa_connexion_requise")}
        </p>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <p className="label text-slate-300">{t("resa_date_souhaitee")}</p>
          <Calendrier
            mode="jour"
            debut={date}
            onChange={(d) => {
              setDate(d);
              // Garde le creneau choisi s'il est libre ce jour-la, sinon prend le premier libre.
              if (d && !creneauSalleDisponible(reservationsExistantes, d, creneau)) {
                const libre = ["matin", "apres_midi", "journee"].find((c) => creneauSalleDisponible(reservationsExistantes, d, c));
                if (libre) setCreneau(libre);
              }
            }}
            min={aujourdhuiCle()}
            etatJour={etatJourSalle}
            langue={langue}
          />
        </div>

        {date && (
          <div>
            <label className="label text-slate-300">{t("resa_creneau")}</label>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {[
                { valeur: "matin", icone: "☀️", libelle: t("resa_matin"), pris: matinPris, raison: t("resa_deja_reserve"), couleur: "from-amber-400 to-orange-500" },
                { valeur: "apres_midi", icone: "🌇", libelle: t("resa_apres_midi"), pris: apresMidiPris, raison: t("resa_deja_reserve"), couleur: "from-rose-500 to-fuchsia-600" },
                { valeur: "journee", icone: "📅", libelle: t("resa_journee"), pris: matinPris || apresMidiPris, raison: t("resa_non_disponible"), couleur: "from-indigo-600 to-blue-600" },
              ].map((c) => {
                const choisi = creneau === c.valeur && !c.pris;
                return (
                  <label
                    key={c.valeur}
                    className={
                      "relative flex cursor-pointer flex-col items-center gap-1 rounded-2xl p-4 text-center transition " +
                      (c.pris
                        ? "cursor-not-allowed bg-slate-100 text-slate-400 line-through"
                        : choisi
                        ? "bg-gradient-to-br text-white shadow-lg ring-2 ring-white/60 " + c.couleur
                        : "bg-white text-slate-800 shadow-sm ring-1 ring-slate-200 hover:ring-indigo-300")
                    }
                  >
                    <input
                      type="radio"
                      name="creneau"
                      value={c.valeur}
                      checked={creneau === c.valeur}
                      disabled={c.pris}
                      onChange={(e) => setCreneau(e.target.value)}
                      className="sr-only"
                    />
                    <span className="text-2xl" aria-hidden="true">{c.icone}</span>
                    <span className="font-semibold">{c.libelle}</span>
                    {c.pris && <span className="text-xs no-underline">{c.raison}</span>}
                  </label>
                );
              })}
            </div>
          </div>
        )}

        <div>
          <label className="label text-slate-300">{t("resa_nom_complet")}</label>
          <input required value={nom} onChange={(e) => setNom(e.target.value)} className="input" />
        </div>

        <div>
          <label className="label text-slate-300">{t("resa_email")}</label>
          <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="input" />
        </div>

        <div>
          <label className="label text-slate-300">{t("resa_telephone")}</label>
          <input required value={telephone} onChange={(e) => setTelephone(e.target.value)} className="input" />
        </div>

        <div>
          <label className="label text-slate-300">{t("resa_message_optionnel")}</label>
          <textarea value={message} onChange={(e) => setMessage(e.target.value)} className="input min-h-20" />
        </div>

        <ChoixExtras
          extras={extrasSalle}
          idsChoisis={extrasIds}
          onChangeIds={setExtrasIds}
          nombrePersonnes={nombrePersonnes}
          onChangeNombrePersonnes={setNombrePersonnes}
          libellePrincipal={t("resa_location_salle")}
          montantPrincipal={prixSalle}
          lignesExtras={lignesExtras}
        />

        <div>
          <label className="mb-2 block text-sm text-slate-300">{t("resa_mode_paiement")}</label>
          <div className="space-y-2">
            {PAIEMENT_EN_LIGNE_ACTIF && (
              <label className="flex items-center gap-2 rounded-lg bg-slate-700 p-3 text-sm">
                <input type="radio" name="modePaiement" value="carte" checked={modePaiement === "carte"} onChange={() => setModePaiement("carte")} />
                {t("resa_payer_carte")}
              </label>
            )}
            <label className="flex items-center gap-2 rounded-lg bg-slate-700 p-3 text-sm">
              <input type="radio" name="modePaiement" value="sur_place" checked={modePaiement === "sur_place"} onChange={() => setModePaiement("sur_place")} />
              {t("resa_payer_place")}
            </label>
          </div>
        </div>

        {montant > 0 && (
          <p className="text-sm text-slate-300">
            {t("resa_prix_total")} : <span className="font-bold text-emerald-400">{montant.toLocaleString("fr-CA")} $</span>
          </p>
        )}

        {erreur && <p className="text-sm text-red-400">{erreur}</p>}

        <button type="submit" disabled={enCours} className="w-full rounded-lg bg-blue-600 py-3 font-semibold hover:bg-blue-700 disabled:opacity-50">
          {enCours
            ? modePaiement === "carte"
              ? t("resa_redirection_paiement")
              : t("resa_envoi")
            : user
            ? modePaiement === "carte"
              ? t("resa_payer_carte")
              : t("resa_demander")
            : t("resa_titre_salle")}
        </button>
      </form>

      {afficherConnexion && <ModalConnexion onFerme={() => setAfficherConnexion(false)} />}
    </div>
  );
}
