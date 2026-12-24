"use client";

import { useEffect, useRef, useState } from "react";
import { useLanguage } from "@/lib/LanguageContext";
import { getParametres } from "@/lib/store";
import {
  EtatVue,
  MessageEnsemble,
  Participant,
  SessionEnsemble,
  adresseInvitation,
  codeDepuisAdresse,
  memoriserNom,
  nomMemorise,
  nouveauCode,
  rejoindreEnsemble,
} from "@/lib/visiteEnsemble";
import { MAX_SPECTATEURS, diffuserCamera, memoriserPlaces, ouvrirCamera, placesMemorisees, regarderCamera } from "@/lib/cameraGuide";

// Video du guide a afficher dans la visite : son flux, sa place dans chaque piece, et si c'est
// la sienne (le guide se voit aussi, pour verifier le fond vert ; sans le son).
export interface VideoGuide {
  flux: MediaStream;
  places: Record<string, number>;
  moi: boolean;
  nom?: string;
}

export interface LienEnsemble {
  guide: boolean;
  envoyerVue: (etat: EtatVue) => void;
}

interface PanneauEnsembleProps {
  // Incremente a chaque clic sur le bouton « Visite accompagnee » de la barre du haut.
  demande: number;
  // Session ouverte (ou fermee) : la visite envoie alors sa vue (guide) ou suit celle du guide.
  onSession: (lien: LienEnsemble | null) => void;
  // Invite : nouvelle vue du guide.
  onVue: (etat: EtatVue, nomGuide?: string) => void;
  // Guide : vue actuelle, renvoyee a chaque nouvel arrivant.
  etatActuel: () => EtatVue | null;
  // Invite : suit-il la vue du guide ?
  suivre: boolean;
  onSuivre: () => void;
  // Seul un administrateur peut lancer une visite accompagnee. Un visiteur peut seulement
  // la demander, ou rejoindre celle a laquelle on l'a invite (lien ?ensemble=CODE).
  peutGuider: boolean;
  onVideoGuide?: (video: VideoGuide | null) => void;
}

// Visite accompagnee en direct : demarrage (guide), invitation, participants et messages.
export default function PanneauEnsemble({ demande, onSession, onVue, etatActuel, suivre, onSuivre, peutGuider, onVideoGuide }: PanneauEnsembleProps) {
  const { t } = useLanguage();
  // Visiteur : fenetre « Demander une visite accompagnee » (numero WhatsApp d'Horizon 360).
  const [demandeVisiteur, setDemandeVisiteur] = useState<{ whatsapp: string } | null>(null);
  const [dialogue, setDialogue] = useState<{ code: string; guide: boolean } | null>(null);
  const [session, setSession] = useState<{ code: string; guide: boolean } | null>(null);
  const [nom, setNom] = useState(nomMemorise);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [messages, setMessages] = useState<MessageEnsemble[]>([]);
  const [texte, setTexte] = useState("");
  const [connecte, setConnecte] = useState(false);
  const [replie, setReplie] = useState(false);
  const [copie, setCopie] = useState(false);
  const sessionRef = useRef<SessionEnsemble | null>(null);
  const rappelsRef = useRef({ onSession, onVue, etatActuel });
  const nomGuideRef = useRef<string | undefined>(undefined);
  const listeRef = useRef<HTMLDivElement>(null);
  // Video du guide : diffusion (guide) ou reception (invite).
  const diffusionRef = useRef<ReturnType<typeof diffuserCamera> | null>(null);
  const regardRef = useRef<ReturnType<typeof regarderCamera> | null>(null);
  const fluxRecuRef = useRef<MediaStream | null>(null);
  const placesRef = useRef<Record<string, number>>({});
  const participantsRef = useRef<Participant[]>([]);
  const onVideoGuideRef = useRef(onVideoGuide);
  const fluxGuideRef = useRef<MediaStream | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraErreur, setCameraErreur] = useState(false);
  const [placeOk, setPlaceOk] = useState(false);

  const peutGuiderRef = useRef(peutGuider);
  useEffect(() => {
    rappelsRef.current = { onSession, onVue, etatActuel };
    onVideoGuideRef.current = onVideoGuide;
    participantsRef.current = participants;
    nomGuideRef.current = participants.find((p) => p.guide)?.nom;
    peutGuiderRef.current = peutGuider;
  });

  // Lien d'invitation (?ensemble=CODE) : on propose de rejoindre.
  // Arrivee depuis une visite groupee de la maquette (&auto=1) : on entre directement avec le
  // nom deja donne ; le guide (&guide=1, administrateur) reprend son role de guide.
  const autoRef = useRef<{ code: string; guide: boolean } | null>(null);
  useEffect(() => {
    const code = codeDepuisAdresse();
    if (!code) return;
    const p = new URLSearchParams(window.location.search);
    if (p.get("auto") === "1") {
      autoRef.current = { code, guide: p.get("guide") === "1" };
      p.delete("auto");
      p.delete("guide");
      window.history.replaceState(window.history.state, "", window.location.pathname + "?" + p.toString());
      if (!autoRef.current.guide) {
        autoRef.current = null;
        demarrer({ code, guide: false });
        return;
      }
      return;
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDialogue({ code, guide: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Guide : on attend que son compte administrateur soit confirme.
  useEffect(() => {
    if (!peutGuider || !autoRef.current) return;
    const { code } = autoRef.current;
    autoRef.current = null;
    demarrer({ code, guide: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [peutGuider]);

  // Bouton de la barre du haut : demarrer une visite, ou deplier le panneau.
  useEffect(() => {
    if (demande === 0) return;
    if (sessionRef.current) setReplie((r) => !r);
    else if (peutGuiderRef.current) setDialogue({ code: nouveauCode(), guide: true });
    else {
      setDemandeVisiteur({ whatsapp: "" });
      getParametres()
        .then((p) => setDemandeVisiteur((d) => (d ? { whatsapp: (p.whatsapp || "").replace(/[^0-9]/g, "") } : d)))
        .catch(() => {});
    }
  }, [demande]);

  useEffect(() => {
    listeRef.current?.scrollTo({ top: listeRef.current.scrollHeight });
  }, [messages]);

  useEffect(
    () => () => {
      diffusionRef.current?.arreter();
      regardRef.current?.arreter();
      sessionRef.current?.quitter();
    },
    []
  );

  const spectateurs = (liste: Participant[]) => liste.filter((p) => !p.guide && p.id).map((p) => p.id as string);

  // Invite : video recue (ou perdue), avec les places du guide.
  function signalerVideoRecue() {
    const flux = fluxRecuRef.current;
    onVideoGuideRef.current?.(flux ? { flux, places: placesRef.current, moi: false, nom: nomGuideRef.current } : null);
  }

  // Guide : allumer / eteindre sa video.
  async function basculerCamera() {
    const s = sessionRef.current;
    if (!s) return;
    if (diffusionRef.current) {
      diffusionRef.current.arreter();
      diffusionRef.current = null;
      setCameraActive(false);
      s.envoyerCamera({ actif: false, places: placesRef.current });
      onVideoGuideRef.current?.(null);
      return;
    }
    setCameraErreur(false);
    try {
      const flux = await ouvrirCamera();
      placesRef.current = placesMemorisees();
      fluxGuideRef.current = flux;
      const diffusion = diffuserCamera(flux, s.envoyerSignalCamera);
      diffusionRef.current = diffusion;
      setCameraActive(true);
      s.envoyerCamera({ actif: true, places: placesRef.current });
      diffusion.majSpectateurs(spectateurs(participantsRef.current));
      onVideoGuideRef.current?.({ flux, places: placesRef.current, moi: true });
    } catch {
      setCameraErreur(true);
    }
  }

  // Guide : il se tient la ou il regarde, dans la piece actuelle.
  function placerIci() {
    const etat = rappelsRef.current.etatActuel();
    const s = sessionRef.current;
    if (!etat || !s) return;
    placesRef.current = { ...placesRef.current, [etat.url]: etat.yaw };
    memoriserPlaces(placesRef.current);
    s.envoyerCamera({ actif: !!diffusionRef.current, places: placesRef.current });
    setPlaceOk(true);
    setTimeout(() => setPlaceOk(false), 2500);
    // Nouvel objet : la visite replace la silhouette du guide.
    if (diffusionRef.current && fluxGuideRef.current) onVideoGuideRef.current?.({ flux: fluxGuideRef.current, places: placesRef.current, moi: true });
  }

  function demarrer(choix?: { code: string; guide: boolean }) {
    const d = choix || dialogue;
    if (!d) return;
    const { code, guide } = d;
    const nomFinal = nom.trim().slice(0, 40) || (guide ? t("ensemble_guide_nom") : t("ensemble_invite_nom"));
    memoriserNom(nom.trim());
    const s = rejoindreEnsemble(
      code,
      { nom: nomFinal, guide },
      {
        onVue: (etat) => !guide && rappelsRef.current.onVue(etat, nomGuideRef.current),
        onMessage: (m) => setMessages((liste) => [...liste.slice(-60), m]),
        onParticipants: (liste) => {
          setParticipants(liste);
          diffusionRef.current?.majSpectateurs(spectateurs(liste));
        },
        onArrivee: () => {
          if (!guide) return;
          const etat = rappelsRef.current.etatActuel();
          // Petit delai : le nouvel arrivant doit d'abord etre abonne.
          if (etat) setTimeout(() => sessionRef.current?.envoyerVue(etat), 600);
          if (diffusionRef.current) setTimeout(() => sessionRef.current?.envoyerCamera({ actif: true, places: placesRef.current }), 600);
        },
        onConnecte: setConnecte,
        onCamera: (etat) => {
          if (guide) return;
          placesRef.current = etat.places;
          if (!etat.actif) regardRef.current?.arreter();
          else signalerVideoRecue();
        },
        onSignalCamera: (signal) => {
          if (guide) diffusionRef.current?.recevoir(signal);
          else regardRef.current?.recevoir(signal);
        },
      }
    );
    if (!guide) {
      regardRef.current = regarderCamera(s.envoyerSignalCamera, (flux) => {
        fluxRecuRef.current = flux;
        signalerVideoRecue();
      });
    }
    sessionRef.current = s;
    setSession({ code, guide });
    setDialogue(null);
    setReplie(false);
    onSession({ guide, envoyerVue: s.envoyerVue });
    // Guide : sa vue part aussi vers ceux qui sont arrives avant lui.
    if (guide) {
      setTimeout(() => {
        const etat = rappelsRef.current.etatActuel();
        if (etat) s.envoyerVue(etat);
      }, 1200);
    }
  }

  function quitter() {
    diffusionRef.current?.arreter();
    diffusionRef.current = null;
    regardRef.current?.arreter();
    regardRef.current = null;
    setCameraActive(false);
    onVideoGuideRef.current?.(null);
    sessionRef.current?.quitter();
    sessionRef.current = null;
    setSession(null);
    setMessages([]);
    setParticipants([]);
    onSession(null);
  }

  function envoyer(e: React.FormEvent) {
    e.preventDefault();
    if (!texte.trim()) return;
    sessionRef.current?.envoyerMessage(texte.trim());
    setTexte("");
  }

  async function copier() {
    if (!session) return;
    try {
      await navigator.clipboard.writeText(adresseInvitation(session.code));
      setCopie(true);
      setTimeout(() => setCopie(false), 2000);
    } catch {
      prompt("", adresseInvitation(session.code));
    }
  }

  const guideNom = participants.find((p) => p.guide)?.nom;

  return (
    <>
      <style>{STYLES}</style>
      {dialogue && (
        <div className="h360-fenetre-emplacement" onClick={() => setDialogue(null)}>
          <form
            className="h360-ens-dialogue"
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              demarrer();
            }}
          >
            <p className="h360-ens-titre">{dialogue.guide ? t("ensemble_titre") : t("ensemble_rejoindre_texte")}</p>
            {dialogue.guide && <p className="h360-ens-texte">{t("ensemble_explication")}</p>}
            <label className="h360-ens-champ">
              <span>{t("ensemble_votre_nom")}</span>
              <input value={nom} onChange={(e) => setNom(e.target.value)} maxLength={40} autoFocus className="input" />
            </label>
            <div className="h360-ens-actions">
              <button type="submit" className="h360-ens-bouton-fort">
                {dialogue.guide ? t("ensemble_demarrer") : t("ensemble_rejoindre")}
              </button>
              <button type="button" onClick={() => setDialogue(null)} className="h360-ens-bouton">
                {t("visite_fermer")}
              </button>
            </div>
          </form>
        </div>
      )}

      {demandeVisiteur && (
        <div className="h360-fenetre-emplacement" onClick={() => setDemandeVisiteur(null)}>
          <div className="h360-ens-dialogue" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={t("ensemble_demande_titre")}>
            <p className="h360-ens-titre">{t("ensemble_demande_titre")}</p>
            <p className="h360-ens-texte">{t("ensemble_demande_texte")}</p>
            <div className="h360-ens-actions">
              {demandeVisiteur.whatsapp && (
                <a
                  href={
                    "https://wa.me/" +
                    demandeVisiteur.whatsapp +
                    "?text=" +
                    encodeURIComponent(t("ensemble_demande_message") + " " + location.origin + location.pathname)
                  }
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h360-partage-whatsapp"
                >
                  {t("ensemble_demande_whatsapp")}
                </a>
              )}
              <a href="/contact" className="h360-ens-bouton">
                {t("ensemble_demande_contact")}
              </a>
              <button type="button" onClick={() => setDemandeVisiteur(null)} className="h360-ens-bouton">
                {t("visite_fermer")}
              </button>
            </div>
          </div>
        </div>
      )}

      {session && (
        <div className={"h360-ens-panneau" + (replie ? " h360-ens-replie" : "")}>
          <div className="h360-ens-entete">
            <button type="button" onClick={() => setReplie(!replie)} className="h360-ens-statut">
              <span className={"h360-ens-pastille" + (connecte ? " h360-ens-pastille-ok" : "")} />
              {!connecte ? t("ensemble_connexion") : session.guide ? t("ensemble_guide") : t("ensemble_invite") + " " + (guideNom || "...")}
              <span className="h360-ens-nombre">
                · {participants.length} {t("ensemble_participants")}
              </span>
            </button>
            <button type="button" onClick={quitter} className="h360-ens-quitter" aria-label={t("ensemble_quitter")} title={t("ensemble_quitter")}>
              ×
            </button>
          </div>

          {!replie && (
            <>
              {session.guide && (
                <div className="h360-ens-invitation">
                  <p>{t("ensemble_inviter")}</p>
                  <p className="h360-partage-url">{adresseInvitation(session.code)}</p>
                  <div className="h360-ens-actions">
                    <a
                      href={"https://wa.me/?text=" + encodeURIComponent(t("ensemble_partage_texte") + " " + adresseInvitation(session.code))}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="h360-partage-whatsapp"
                    >
                      WhatsApp
                    </a>
                    <button type="button" onClick={copier} className="h360-ens-bouton">
                      {copie ? t("visite_lien_copie") : t("visite_copier_lien")}
                    </button>
                  </div>
                  <div className="h360-ens-actions">
                    <button type="button" onClick={basculerCamera} disabled={!connecte} className={cameraActive ? "h360-ens-bouton" : "h360-ens-bouton-fort"}>
                      {cameraActive ? t("ensemble_video_arreter") : t("ensemble_video_demarrer")}
                    </button>
                    {cameraActive && (
                      <button type="button" onClick={placerIci} className="h360-ens-bouton-fort">
                        {placeOk ? t("ensemble_video_place_ok") : t("ensemble_video_placer")}
                      </button>
                    )}
                  </div>
                  {cameraActive && <p className="h360-ens-aide">{t("ensemble_video_aide")}</p>}
                  {cameraActive && participants.filter((p) => !p.guide).length > MAX_SPECTATEURS && <p className="h360-ens-aide">{t("ensemble_video_limite")}</p>}
                  {cameraErreur && <p className="h360-ens-erreur">{t("ensemble_video_refus")}</p>}
                </div>
              )}
              {!session.guide && !suivre && (
                <button type="button" onClick={onSuivre} className="h360-ens-suivre">
                  {t("ensemble_libre")} · <strong>{t("ensemble_suivre")}</strong>
                </button>
              )}
              <div ref={listeRef} className="h360-ens-messages">
                {messages.map((m) => (
                  <p key={m.id} className="h360-ens-message">
                    <strong className={m.guide ? "h360-ens-auteur-guide" : ""}>{m.nom}</strong> {m.texte}
                  </p>
                ))}
              </div>
              <form onSubmit={envoyer} className="h360-ens-saisie">
                <input value={texte} onChange={(e) => setTexte(e.target.value)} placeholder={t("ensemble_ecrire")} maxLength={500} className="input" />
                <button type="submit" className="h360-ens-bouton-fort">
                  {t("ensemble_envoyer")}
                </button>
              </form>
            </>
          )}
        </div>
      )}
    </>
  );
}

const STYLES = `
.h360-ens-dialogue {
  width: min(460px, 100%); padding: 20px; border-radius: 18px; background: #0f172a; color: #fff;
  border: 1px solid rgba(255, 255, 255, .15); box-shadow: 0 20px 60px rgba(0, 0, 0, .5);
  font-family: var(--font-geist-sans), system-ui, sans-serif;
}
.h360-ens-titre { font-size: 18px; font-weight: 700; color: #fff; }
.h360-ens-texte { margin-top: 8px; font-size: 14px; line-height: 1.5; color: rgba(255, 255, 255, .8); }
.h360-ens-champ { display: block; margin-top: 14px; font-size: 13px; color: rgba(255, 255, 255, .8); }
.h360-ens-champ span { display: block; margin-bottom: 4px; font-weight: 600; }
.h360-ens-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 12px; }
.h360-ens-bouton-fort { padding: 8px 16px; border-radius: 999px; background: #fff; color: #0f172a; font-size: 13px; font-weight: 700; cursor: pointer; }
.h360-ens-bouton-fort:hover { background: #e2e8f0; }
.h360-ens-bouton { padding: 8px 16px; border-radius: 999px; background: rgba(255, 255, 255, .15); color: #fff; font-size: 13px; font-weight: 600; cursor: pointer; }
.h360-ens-bouton:hover { background: rgba(255, 255, 255, .28); }
.h360-ens-panneau {
  position: absolute; right: 16px; top: calc(64px + env(safe-area-inset-top)); z-index: 26;
  display: flex; flex-direction: column; width: min(340px, calc(100% - 32px)); max-height: min(60vh, 520px);
  border-radius: 16px; background: rgba(15, 23, 42, .9); border: 1px solid rgba(255, 255, 255, .18); color: #fff;
  backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px); box-shadow: 0 14px 40px rgba(0, 0, 0, .45);
  font-family: var(--font-geist-sans), system-ui, sans-serif; overflow: hidden;
}
.h360-ens-entete { display: flex; align-items: center; gap: 6px; padding: 10px 10px 10px 14px; }
.h360-ens-statut { flex: 1; display: flex; align-items: center; gap: 8px; text-align: left; color: #fff; font-size: 13px; font-weight: 700; cursor: pointer; background: none; }
.h360-ens-nombre { font-weight: 500; color: rgba(255, 255, 255, .7); }
.h360-ens-pastille { width: 9px; height: 9px; border-radius: 999px; background: #f59e0b; flex: none; }
.h360-ens-pastille-ok { background: #22c55e; box-shadow: 0 0 0 3px rgba(34, 197, 94, .3); }
.h360-ens-quitter { width: 28px; height: 28px; border-radius: 999px; background: rgba(255, 255, 255, .12); color: #fff; font-size: 18px; line-height: 1; cursor: pointer; }
.h360-ens-quitter:hover { background: rgba(255, 255, 255, .25); }
.h360-ens-invitation { padding: 0 14px 10px; font-size: 13px; color: rgba(255, 255, 255, .85); }
.h360-ens-invitation .h360-partage-url { margin-top: 6px; }
.h360-ens-suivre { margin: 0 14px 8px; padding: 8px 12px; border-radius: 10px; background: #fde047; color: #0f172a; font-size: 13px; text-align: left; cursor: pointer; }
.h360-ens-messages { flex: 1; min-height: 60px; overflow-y: auto; padding: 8px 14px; border-top: 1px solid rgba(255, 255, 255, .1); }
.h360-ens-message { margin: 4px 0; font-size: 14px; line-height: 1.4; color: rgba(255, 255, 255, .92); word-wrap: break-word; }
.h360-ens-message strong { color: #fff; }
.h360-ens-auteur-guide { color: #fde047 !important; }
.h360-ens-saisie { display: flex; gap: 6px; padding: 10px; border-top: 1px solid rgba(255, 255, 255, .1); }
.h360-ens-saisie .input { padding: 6px 12px; }
.h360-ens-replie { max-height: none; }
.h360-ens-aide { margin-top: 8px; font-size: 12px; line-height: 1.45; color: rgba(255, 255, 255, .78); }
.h360-ens-erreur { margin-top: 8px; padding: 6px 8px; border-radius: 8px; background: rgba(239, 68, 68, .25); font-size: 12px; color: #fecaca; }
`;
