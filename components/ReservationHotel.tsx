"use client";

import { useEffect, useState } from "react";
import { creerReservation, getReservationsParBien, getChambresParHotel, getChambreParId, Reservation, ChambreHotel } from "@/lib/store";
import { useAuth } from "@/lib/AuthContext";
import { useLanguage } from "@/lib/LanguageContext";
import { periodeHotelDisponible } from "@/lib/disponibilite";
import ModalConnexion from "./ModalConnexion";
import Calendrier, { aujourdhuiCle, EtatJour } from "./Calendrier";
import ChoixExtras from "./ChoixExtras";
import { calculerExtras, extraParPersonne } from "@/lib/prix";
import { PAIEMENT_EN_LIGNE_ACTIF } from "@/lib/fonctionnalites";

interface ReservationHotelProps {
  hotelId: string;
  // Si fourni, la reservation cible directement cette chambre (pas de selecteur affiche) -
  // utilise depuis la fiche detaillee d'une chambre.
  chambreIdFixe?: string;
}

export default function ReservationHotel({ hotelId, chambreIdFixe }: ReservationHotelProps) {
  const { user } = useAuth();
  const { t, langue } = useLanguage();
  const [afficherConnexion, setAfficherConnexion] = useState(false);
  const [dateArrivee, setDateArrivee] = useState("");
  const [dateDepart, setDateDepart] = useState("");
  const [nom, setNom] = useState("");
  const [email, setEmail] = useState("");
  const [telephone, setTelephone] = useState("");
  const [message, setMessage] = useState("");
  const [reservationsExistantes, setReservationsExistantes] = useState<Reservation[]>([]);
  const [chambres, setChambres] = useState<ChambreHotel[]>([]);
  const [chambreId, setChambreId] = useState(chambreIdFixe || "");
  const [extrasIds, setExtrasIds] = useState<string[]>([]);
  const [nombrePersonnes, setNombrePersonnes] = useState(1);
  const [modePaiement, setModePaiement] = useState<"carte" | "sur_place">(PAIEMENT_EN_LIGNE_ACTIF ? "carte" : "sur_place");
  const [envoye, setEnvoye] = useState(false);
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState("");

  useEffect(() => {
    async function charger() {
      if (chambreIdFixe) {
        const [res, chambre] = await Promise.all([getReservationsParBien(hotelId), getChambreParId(chambreIdFixe)]);
        setReservationsExistantes(res);
        setChambres(chambre ? [chambre] : []);
        setChambreId(chambreIdFixe);
        return;
      }
      const [res, chs] = await Promise.all([getReservationsParBien(hotelId), getChambresParHotel(hotelId)]);
      setReservationsExistantes(res);
      setChambres(chs.filter((c) => c.statut === "disponible"));
    }
    charger();
  }, [hotelId, chambreIdFixe]);

  useEffect(() => {
    if (user?.email) {
      setEmail(user.email);
    }
  }, [user]);

  const cleSauvegarde = "resa_form_hotel_" + hotelId + (chambreIdFixe ? "_" + chambreIdFixe : "");

  // Restaure le formulaire si l'utilisateur revient sur la page (ex: apres une connexion Google,
  // qui recharge completement le navigateur et effacerait sinon tout ce qui a ete tape).
  useEffect(() => {
    try {
      const sauvegarde = sessionStorage.getItem(cleSauvegarde);
      if (!sauvegarde) return;
      const d = JSON.parse(sauvegarde);
      if (d.dateArrivee) setDateArrivee(d.dateArrivee);
      if (d.dateDepart) setDateDepart(d.dateDepart);
      if (d.nom) setNom(d.nom);
      if (d.telephone) setTelephone(d.telephone);
      if (d.message) setMessage(d.message);
      if (d.chambreId && !chambreIdFixe) setChambreId(d.chambreId);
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
      sessionStorage.setItem(
        cleSauvegarde,
        JSON.stringify({ dateArrivee, dateDepart, nom, telephone, message, chambreId, modePaiement, extrasIds, nombrePersonnes })
      );
    } catch {
      // pas grave si sessionStorage n'est pas disponible (navigation privee, etc.)
    }
  }, [cleSauvegarde, dateArrivee, dateDepart, nom, telephone, message, chambreId, modePaiement, extrasIds, nombrePersonnes]);

  // On reserve toujours une chambre : son prix et ses options font le total.
  const chambreSelectionnee = chambres.find((c) => c.id === chambreId);
  const prixParNuit = chambreSelectionnee ? chambreSelectionnee.prixParNuit : 0;
  const extrasChambre = chambreSelectionnee?.extras || [];
  const nuits =
    dateArrivee && dateDepart && dateDepart > dateArrivee
      ? Math.round((new Date(dateDepart).getTime() - new Date(dateArrivee).getTime()) / (1000 * 60 * 60 * 24))
      : 0;
  const montantHebergement = nuits * prixParNuit;
  const { lignes: lignesExtras, total: totalExtras } = calculerExtras(extrasChambre, extrasIds, nuits, nombrePersonnes);
  const montant = montantHebergement + totalExtras;
  const nombrePersonnesUtile = lignesExtras.some(extraParPersonne) ? nombrePersonnes : undefined;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErreur("");

    if (!user) {
      setAfficherConnexion(true);
      return;
    }

    if (!dateArrivee || !dateDepart) {
      setErreur(t("resa_choisir_dates"));
      return;
    }
    if (dateDepart <= dateArrivee) {
      setErreur(t("resa_depart_apres_arrivee"));
      return;
    }
    if (!chambreSelectionnee) {
      setErreur(t("resa_choisir_chambre_requis"));
      return;
    }

    const disponible = periodeHotelDisponible(reservationsExistantes, chambreId || undefined, dateArrivee, dateDepart);
    if (!disponible) {
      setErreur(t("resa_dates_indisponibles"));
      return;
    }

    setEnCours(true);

    if (modePaiement === "carte") {
      try {
        const reponse = await fetch("/api/creer-paiement", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            typeBien: "hotel",
            bienId: hotelId,
            chambreId: chambreId || undefined,
            nomClient: nom,
            emailClient: email,
            telephoneClient: telephone,
            dateDebut: dateArrivee,
            dateFin: dateDepart,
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
        typeBien: "hotel",
        bienId: hotelId,
        chambreId: chambreId || undefined,
        nomClient: nom,
        emailClient: email,
        telephoneClient: telephone,
        dateDebut: dateArrivee,
        dateFin: dateDepart,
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
      <div className="rounded-xl bg-white shadow-sm ring-1 ring-slate-200 p-6 text-slate-900">
        <p className="text-lg font-semibold text-emerald-600">{t("resa_envoyee_titre")}</p>
        <p className="mt-2 text-slate-600">{t("resa_envoyee_texte")}</p>
      </div>
    );
  }

  // Nuit deja prise pour la chambre choisie (ou pour l'hotel entier s'il n'a pas de chambres).
  // Tant qu'aucune chambre n'est choisie, rien n'est bloque : la verification finale a lieu a l'envoi.
  function etatNuit(date: string): EtatJour {
    if (chambres.length > 0 && !chambreId) return "libre";
    const cible = chambreId || undefined;
    const prise = reservationsExistantes.some(
      (r) => (r.chambreId || undefined) === cible && r.dateDebut <= date && date < r.dateFin
    );
    return prise ? "complet" : "libre";
  }

  return (
    <div className="rounded-xl bg-white shadow-sm ring-1 ring-slate-200 p-6 text-slate-900">
      <h3 className="mb-4 text-lg font-semibold">{t("resa_titre_hotel")}</h3>

      {!user && (
        <p className="mb-4 rounded-lg bg-slate-100 p-3 text-sm text-slate-600">
          {t("resa_connexion_requise")}
        </p>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <p className="label text-slate-600">
            {t("resa_arrivee")} / {t("resa_depart")}
          </p>
          <Calendrier
            mode="periode"
            debut={dateArrivee}
            fin={dateDepart}
            onChange={(a, d) => {
              setDateArrivee(a);
              setDateDepart(d);
            }}
            min={aujourdhuiCle()}
            etatJour={etatNuit}
            langue={langue}
          />
        </div>

        {!chambreIdFixe && chambres.length === 0 && (
          <p className="rounded-lg bg-slate-100 p-3 text-sm text-slate-600">{t("resa_aucune_chambre")}</p>
        )}

        {!chambreIdFixe && chambres.length > 0 && (
          <div>
            <label className="label text-slate-600">{t("resa_choisir_chambre")}</label>
            <select
              required
              value={chambreId}
              onChange={(e) => {
                setChambreId(e.target.value);
                // Les options dependent de la chambre : on repart d'une selection vide.
                setExtrasIds([]);
              }}
              className="input"
            >
              <option value="">{t("resa_chambre_selectionner")}</option>
              {chambres.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nom} — {c.prixParNuit.toLocaleString("fr-CA")} $/nuit
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label className="label text-slate-600">{t("resa_nom_complet")}</label>
          <input required value={nom} onChange={(e) => setNom(e.target.value)} className="input" />
        </div>

        <div>
          <label className="label text-slate-600">{t("resa_email")}</label>
          <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="input" />
        </div>

        <div>
          <label className="label text-slate-600">{t("resa_telephone")}</label>
          <input required value={telephone} onChange={(e) => setTelephone(e.target.value)} className="input" />
        </div>

        <div>
          <label className="label text-slate-600">{t("resa_message_optionnel")}</label>
          <textarea value={message} onChange={(e) => setMessage(e.target.value)} className="input min-h-20" />
        </div>

        <ChoixExtras
          extras={extrasChambre}
          idsChoisis={extrasIds}
          onChangeIds={setExtrasIds}
          nombrePersonnes={nombrePersonnes}
          onChangeNombrePersonnes={setNombrePersonnes}
          libellePrincipal={t("resa_hebergement") + (nuits > 0 ? " (" + nuits + " × " + prixParNuit.toLocaleString("fr-CA") + " $)" : "")}
          montantPrincipal={montantHebergement}
          lignesExtras={lignesExtras}
        />

        <div>
          <label className="mb-2 block text-sm text-slate-600">{t("resa_mode_paiement")}</label>
          <div className="space-y-2">
            {PAIEMENT_EN_LIGNE_ACTIF && (
              <label className="flex items-center gap-2 rounded-lg bg-slate-100 p-3 text-sm">
                <input type="radio" name="modePaiement" value="carte" checked={modePaiement === "carte"} onChange={() => setModePaiement("carte")} />
                {t("resa_payer_carte")}
              </label>
            )}
            <label className="flex items-center gap-2 rounded-lg bg-slate-100 p-3 text-sm">
              <input type="radio" name="modePaiement" value="sur_place" checked={modePaiement === "sur_place"} onChange={() => setModePaiement("sur_place")} />
              {t("resa_payer_place")}
            </label>
          </div>
        </div>

        {montant > 0 && (
          <p className="text-sm text-slate-600">
            {t("resa_prix_total")} : <span className="font-bold text-emerald-600">{montant.toLocaleString("fr-CA")} $</span>
          </p>
        )}

        {erreur && <p className="text-sm text-red-600">{erreur}</p>}

        <button type="submit" disabled={enCours} className="w-full rounded-lg bg-blue-600 py-3 font-semibold hover:bg-blue-700 disabled:opacity-50 text-white">
          {enCours
            ? modePaiement === "carte"
              ? t("resa_redirection_paiement")
              : t("resa_envoi")
            : user
            ? modePaiement === "carte"
              ? t("resa_payer_carte")
              : t("resa_demander")
            : t("resa_titre_hotel")}
        </button>
      </form>

      {afficherConnexion && <ModalConnexion onFerme={() => setAfficherConnexion(false)} />}
    </div>
  );
}
