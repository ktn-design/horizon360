"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { useAuth } from "@/lib/AuthContext";
import { useLanguage } from "@/lib/LanguageContext";
import { useHotelsVisibles } from "@/components/ReglagesSite";
import {
  PreferencesNotifications,
  PREFERENCES_PAR_DEFAUT,
  abonnementActuel,
  activerNotifications,
  desactiverNotifications,
  iosHorsEcranAccueil,
  lirePreferences,
  notificationsPrisesEnCharge,
  resynchroniserAbonnement,
} from "@/lib/notifications";

const TEXTES = {
  fr: {
    bouton: "Notifications",
    titre: "Notifications",
    intro: "Recevez une alerte sur ce téléphone ou cet ordinateur, même quand le site est fermé.",
    activer: "Activer les notifications",
    desactiver: "Désactiver",
    actives: "Activées sur cet appareil",
    nouveautes: "Nouvelles annonces",
    types: { maison: "Maisons", salle: "Salles", hotel: "Hôtels" },
    villes: "Villes qui vous intéressent (facultatif)",
    villesExemple: "Ex. : Kinshasa, Lubumbashi",
    enregistrer: "Enregistrer mes choix",
    enregistre: "Choix enregistrés ✓",
    compte: "Connecté : vous recevez aussi les réponses à vos messages et le suivi de vos réservations.",
    invite: "Connectez-vous pour recevoir aussi les réponses à vos messages et le suivi de vos réservations.",
    refuse: "Les notifications sont bloquées pour ce site. Autorisez-les dans les réglages du navigateur (icône 🔒 à côté de l'adresse), puis réessayez.",
    nonPris: "Ce navigateur ne permet pas les notifications.",
    ios: "Sur iPhone / iPad : touchez « Partager » puis « Sur l'écran d'accueil », ouvrez Horizon 360 depuis l'écran d'accueil, puis activez les notifications.",
    erreur: "Impossible d'activer les notifications pour le moment.",
    invitationTitre: "Ne ratez aucune nouvelle annonce",
    invitationTexte: "Soyez prévenu dès qu'une maison ou une salle est publiée.",
    plusTard: "Plus tard",
    fermer: "Fermer",
  },
  en: {
    bouton: "Notifications",
    titre: "Notifications",
    intro: "Get alerts on this phone or computer, even when the site is closed.",
    activer: "Turn on notifications",
    desactiver: "Turn off",
    actives: "On for this device",
    nouveautes: "New listings",
    types: { maison: "Houses", salle: "Venues", hotel: "Hotels" },
    villes: "Cities you are interested in (optional)",
    villesExemple: "E.g. Kinshasa, Lubumbashi",
    enregistrer: "Save my choices",
    enregistre: "Choices saved ✓",
    compte: "Signed in: you also get replies to your messages and booking updates.",
    invite: "Sign in to also get replies to your messages and booking updates.",
    refuse: "Notifications are blocked for this site. Allow them in your browser settings (🔒 icon next to the address), then try again.",
    nonPris: "This browser does not support notifications.",
    ios: "On iPhone / iPad: tap “Share” then “Add to Home Screen”, open Horizon 360 from the home screen, then turn on notifications.",
    erreur: "Notifications could not be turned on right now.",
    invitationTitre: "Never miss a new listing",
    invitationTexte: "Be notified as soon as a house or venue is published.",
    plusTard: "Later",
    fermer: "Close",
  },
};

const CLE_INVITATION = "h360-invitation-notifications-v2";

export default function BoutonNotifications() {
  const { langue } = useLanguage();
  const { user } = useAuth();
  const hotelsVisibles = useHotelsVisibles();
  const chemin = usePathname();
  const T = TEXTES[langue];
  const [ouvert, setOuvert] = useState(false);
  const [actif, setActif] = useState(false);
  // Preferences lues dans le navigateur (le panneau n'est affiche qu'apres un clic).
  const [prefs, setPrefs] = useState<PreferencesNotifications>(() => (typeof window === "undefined" ? PREFERENCES_PAR_DEFAUT : lirePreferences()));
  const [villesTexte, setVillesTexte] = useState(() => prefs.villes.join(", "));
  const [enCours, setEnCours] = useState(false);
  const [message, setMessage] = useState<{ type: "ok" | "erreur"; texte: string } | null>(null);
  const [invitation, setInvitation] = useState(false);
  const panneau = useRef<HTMLDivElement>(null);

  // Etat initial : abonnement existant sur cet appareil, preferences enregistrees.
  useEffect(() => {
    abonnementActuel().then((a) => setActif(!!a && Notification.permission === "granted"));
  }, []);

  // Connexion / deconnexion : l'abonnement suit le compte (messages, reservations).
  useEffect(() => {
    resynchroniserAbonnement(langue);
  }, [user, langue]);

  // Invitation 3 s apres l'ouverture d'une page publique, tant que le visiteur n'a ni accepte
  // ni refuse ; « Plus tard » la fait revenir 3 jours apres. (Les navigateurs n'affichent la
  // vraie fenetre d'autorisation qu'apres un clic : d'ou ce bouton « Activer ».)
  useEffect(() => {
    if (chemin?.startsWith("/admin")) return;
    const minuterie = setTimeout(() => {
      if (!notificationsPrisesEnCharge() || iosHorsEcranAccueil()) return;
      if (Notification.permission !== "default") return;
      const plusTard = Number(localStorage.getItem(CLE_INVITATION) || 0);
      if (Date.now() - plusTard < 3 * 24 * 60 * 60 * 1000) return;
      setInvitation(true);
    }, 3000);
    return () => clearTimeout(minuterie);
  }, [chemin]);

  // Clic en dehors du panneau : fermeture.
  useEffect(() => {
    if (!ouvert) return;
    function clic(e: MouseEvent) {
      if (panneau.current && !panneau.current.contains(e.target as Node)) setOuvert(false);
    }
    document.addEventListener("mousedown", clic);
    return () => document.removeEventListener("mousedown", clic);
  }, [ouvert]);

  function preferencesSaisies(): PreferencesNotifications {
    return { ...prefs, villes: villesTexte.split(/[,;]/).map((v) => v.trim()).filter(Boolean) };
  }

  async function activer(p = preferencesSaisies()) {
    setEnCours(true);
    setMessage(null);
    try {
      await activerNotifications(p, langue);
      setActif(true);
      setPrefs(p);
      setMessage({ type: "ok", texte: actif ? T.enregistre : T.actives + " ✓" });
    } catch (e) {
      const code = (e as Error).message;
      setMessage({ type: "erreur", texte: code === "refuse" ? T.refuse : code === "non_pris_en_charge" ? T.nonPris : T.erreur });
    }
    setEnCours(false);
  }

  async function desactiver() {
    setEnCours(true);
    await desactiverNotifications();
    setActif(false);
    setMessage(null);
    setEnCours(false);
  }

  function fermerInvitation() {
    localStorage.setItem(CLE_INVITATION, String(Date.now()));
    setInvitation(false);
  }

  const types = (["maison", "salle", "hotel"] as const).filter((t) => t !== "hotel" || hotelsVisibles);

  // Cles VAPID pas encore configurees sur l'hebergeur : pas de bouton.
  if (!process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY) return null;

  return (
    <div className="relative" ref={panneau}>
      <button
        type="button"
        onClick={() => setOuvert(!ouvert)}
        aria-label={T.bouton}
        aria-expanded={ouvert}
        title={T.bouton}
        className="relative flex h-8 w-8 items-center justify-center rounded-full transition hover:bg-current/10"
      >
        <span aria-hidden="true">🔔</span>
        {actif && <span className="absolute right-0.5 top-0.5 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-white" />}
      </button>

      {ouvert && (
        <div className="absolute right-0 top-10 z-50 w-[min(22rem,calc(100vw-2rem))] space-y-3 rounded-2xl bg-white p-4 text-left text-sm text-slate-900 shadow-2xl ring-1 ring-slate-200">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-base font-bold">🔔 {T.titre}</p>
              <p className="text-slate-600">{T.intro}</p>
            </div>
            <button type="button" onClick={() => setOuvert(false)} aria-label={T.fermer} className="rounded-full px-2 text-lg text-slate-500 hover:bg-slate-100">
              ✕
            </button>
          </div>

          {iosHorsEcranAccueil() ? (
            <p className="rounded-lg bg-amber-50 p-3 text-amber-900">{T.ios}</p>
          ) : (
            <>
              <label className="flex items-center gap-2 font-semibold">
                <input type="checkbox" checked={prefs.nouveautes} onChange={(e) => setPrefs({ ...prefs, nouveautes: e.target.checked })} />
                {T.nouveautes}
              </label>
              {prefs.nouveautes && (
                <div className="space-y-2 pl-6">
                  <div className="flex flex-wrap gap-2">
                    {types.map((t) => {
                      const coche = prefs.types.includes(t);
                      return (
                        <button
                          key={t}
                          type="button"
                          aria-pressed={coche}
                          onClick={() => setPrefs({ ...prefs, types: coche ? prefs.types.filter((x) => x !== t) : [...prefs.types, t] })}
                          className={"rounded-full px-3 py-1 text-xs font-semibold " + (coche ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-700")}
                        >
                          {T.types[t]}
                        </button>
                      );
                    })}
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">{T.villes}</label>
                    <input value={villesTexte} onChange={(e) => setVillesTexte(e.target.value)} placeholder={T.villesExemple} className="input py-2 text-sm" />
                  </div>
                </div>
              )}

              <p className="text-xs text-slate-500">{user ? T.compte : T.invite}</p>

              <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={() => activer()} disabled={enCours} className="rounded-lg bg-blue-600 px-4 py-2 font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
                  {actif ? T.enregistrer : T.activer}
                </button>
                {actif && (
                  <button type="button" onClick={desactiver} disabled={enCours} className="rounded-lg px-3 py-2 font-semibold text-slate-600 hover:bg-slate-100">
                    {T.desactiver}
                  </button>
                )}
                {actif && <span className="text-xs font-semibold text-emerald-700">● {T.actives}</span>}
              </div>
            </>
          )}

          {message && (
            <p className={"rounded-lg px-3 py-2 " + (message.type === "ok" ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700")}>{message.texte}</p>
          )}
        </div>
      )}

      {invitation && !ouvert && (
        <div className="fixed bottom-4 right-4 z-40 w-[min(22rem,calc(100vw-2rem))] rounded-2xl bg-white p-4 text-left text-sm text-slate-900 shadow-2xl ring-1 ring-slate-200">
          <p className="font-bold">🔔 {T.invitationTitre}</p>
          <p className="mt-1 text-slate-600">{T.invitationTexte}</p>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={async () => {
                fermerInvitation();
                await activer(preferencesSaisies());
                setOuvert(true);
              }}
              className="rounded-lg bg-blue-600 px-4 py-2 font-semibold text-white hover:bg-blue-700"
            >
              {T.activer}
            </button>
            <button type="button" onClick={fermerInvitation} className="rounded-lg px-3 py-2 font-semibold text-slate-600 hover:bg-slate-100">
              {T.plusTard}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
