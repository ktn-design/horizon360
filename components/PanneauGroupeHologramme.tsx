"use client";

// Panneau « Visite groupee » de la maquette 3D : creer un groupe et inviter (lien, WhatsApp),
// ou le rejoindre avec un code ; liste des participants, voix (5 au plus), puis entree dans
// l'hologramme du groupe (casque). Sur un ordinateur ou un telephone : on peut creer le groupe,
// inviter et parler, l'hologramme lui-meme s'ouvre dans les casques.
import { useEffect, useRef, useState } from "react";
import { useLanguage } from "@/lib/LanguageContext";
import { memoriserNom, nomMemorise, nouveauCode } from "@/lib/visiteEnsemble";
import type { VisiteDuGroupe } from "./VisionneuseMaquette3D";
import {
  MAX_GROUPE,
  MAX_VOIX,
  codeGroupeDepuisAdresse,
  codeGroupeValide,
  lienGroupe,
  orateursDuGroupe,
  rejoindreGroupe,
  type ConnexionGroupe,
  type GroupeHolo,
  type MembreGroupe,
} from "@/lib/groupeHologramme";
import { creerVoix, type VoixGroupe } from "@/lib/voixGroupe";

interface Props {
  url: string;
  casque: boolean;
  // Seuls les administrateurs creent un groupe ; les visiteurs le rejoignent (lien ou code).
  peutCreer: boolean;
  // Visites 360 ou l'admin peut emmener le groupe (le bien, ou les appartements d'un immeuble).
  visites?: VisiteDuGroupe[];
  onEntrer: (groupe: GroupeHolo, voix?: VoixGroupe) => void;
  // Groupe rejoint (ou quitte) : la maquette a l'ecran affiche et envoie les fleches du groupe.
  onGroupe?: (groupe: GroupeHolo | null) => void;
}

export default function PanneauGroupeHologramme({ url, casque, peutCreer, visites = [], onEntrer, onGroupe }: Props) {
  const { t } = useLanguage();
  const [ouvert, setOuvert] = useState(false);
  const [nom, setNom] = useState("");
  const [codeSaisi, setCodeSaisi] = useState<string | null>(null);
  // Code verifie (rejoindre) : on demande alors le nom.
  const [codeValide, setCodeValide] = useState<string | null>(null);
  const [code, setCode] = useState<string | null>(null);
  const [membres, setMembres] = useState<MembreGroupe[]>([]);
  const [connecte, setConnecte] = useState(false);
  const [voixActive, setVoixActive] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [copie, setCopie] = useState(false);
  const [monId, setMonId] = useState<string | null>(null);
  // Parole : liste choisie par l'admin, main levee, micro ouvert, micro refuse par le navigateur.
  const [parole, setParole] = useState<string[] | null>(null);
  const [mainLevee, setMainLevee] = useState(false);
  const [micOuvert, setMicOuvert] = useState(true);
  const [sansMicro, setSansMicro] = useState(false);
  const connexionRef = useRef<ConnexionGroupe | null>(null);
  const voixRef = useRef<VoixGroupe | null>(null);

  // Lien d'invitation ouvert : le panneau s'ouvre avec le code deja rempli.
  useEffect(() => {
    const invitation = codeGroupeDepuisAdresse(url);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setNom(nomMemorise());
    if (invitation) {
      setCodeValide(invitation); // lien d'invitation : directement le formulaire du nom
      setOuvert(true);
    }
  }, [url]);

  useEffect(
    () => () => {
      voixRef.current?.desactiver();
      connexionRef.current?.quitter();
    },
    []
  );

  function connecter(nouveau: string) {
    const nomFinal = nom.trim().slice(0, 40) || t("ensemble_invite_nom");
    memoriserNom(nom.trim());
    connexionRef.current?.quitter();
    setErreur(null);
    setConnecte(false);
    const connexion = rejoindreGroupe(url, nouveau, { nom: nomFinal, casque, admin: peutCreer }, {
      onMembres: (liste) => {
        setMembres(liste);
        voixRef.current?.majMembres(liste);
        // Groupe complet : les derniers arrives repartent.
        const rang = liste.findIndex((m) => m.id === connexion.groupe.monId);
        if (rang >= MAX_GROUPE) {
          quitter();
          setErreur(t("groupe_complet"));
        }
      },
      onSignal: (signal) => voixRef.current?.recevoir(signal),
      onConnecte: () => setConnecte(true),
      onVisite: (adresse) => partirVers(adresse),
      onParole: () => {
        setParole(connexion.groupe.parole ? [...connexion.groupe.parole] : null);
        voixRef.current?.majMembres(connexion.groupe.membres);
      },
    });
    connexionRef.current = connexion;
    setMonId(connexion.groupe.monId);
    onGroupe?.(connexion.groupe);
    voixRef.current = creerVoix(
      connexion.groupe.monId,
      connexion.envoyerSignal,
      (id) => orateursDuGroupe(connexion.groupe.membres, connexion.groupe.parole).has(id),
      (levee) => {
        connexion.majPresence({ main: levee });
        setMainLevee(levee);
      }
    );
    setParole(null);
    setMainLevee(false);
    setCode(nouveau);
    setCodeSaisi(null);
    setCodeValide(null);
  }

  // Le guide emmene le groupe dans la visite 360 : on ferme l'hologramme puis on y va.
  // La visite accompagnee s'ouvre seule avec le meme nom (?auto=1).
  const [depart, setDepart] = useState(false);
  async function partirVers(adresse: string) {
    setDepart(true);
    setOuvert(true);
    try {
      const { fermerHologrammeCasque } = await import("@/lib/hologrammeCasque");
      await fermerHologrammeCasque();
    } catch {
      // pas d'hologramme ouvert
    }
    window.location.assign(adresse);
  }
  function emmenerDansLaVisite(visite: VisiteDuGroupe) {
    const connexion = connexionRef.current;
    if (!connexion) return;
    const adresse = visite.adresse + "?ensemble=" + nouveauCode() + "&auto=1";
    connexion.envoyerVisite(adresse);
    // Petit delai : le message part avant que la page de l'admin ne change.
    setTimeout(() => partirVers(adresse + "&guide=1"), 400);
  }

  function quitter() {
    voixRef.current?.desactiver();
    voixRef.current = null;
    connexionRef.current?.quitter();
    connexionRef.current = null;
    onGroupe?.(null);
    setCode(null);
    setMembres([]);
    setConnecte(false);
    setVoixActive(false);
    setMainLevee(false);
    setSansMicro(false);
  }

  async function basculerVoix() {
    const voix = voixRef.current;
    const connexion = connexionRef.current;
    if (!voix || !connexion) return;
    setErreur(null);
    if (voixActive) {
      voix.desactiver();
      connexion.majPresence({ voix: false });
      setVoixActive(false);
      return;
    }
    // Tout le monde peut ecouter ; le micro sert seulement si l'admin donne la parole.
    const { micro } = await voix.activer();
    setSansMicro(!micro);
    setMicOuvert(true);
    connexion.majPresence({ voix: true });
    setVoixActive(true);
  }

  const orateurs = orateursDuGroupe(membres, parole);
  const jeSuisAdmin = peutCreer;
  const jeParle = !!monId && orateurs.has(monId) && voixActive && !sansMicro;

  // Admin : donner ou retirer la parole (5 personnes au plus, admin compris).
  function basculerParole(id: string) {
    const connexion = connexionRef.current;
    if (!connexion) return;
    setErreur(null);
    const actuelle = parole || [];
    if (actuelle.includes(id)) {
      connexion.donnerParole(actuelle.filter((x) => x !== id));
      return;
    }
    if (orateurs.size >= MAX_VOIX) {
      setErreur(t("groupe_parole_plein"));
      return;
    }
    connexion.donnerParole([...actuelle.filter((x) => membres.some((m) => m.id === x)), id]);
  }

  function basculerMonMicro() {
    voixRef.current?.basculerMicro();
    setMicOuvert((v) => !v);
  }

  async function copierLien() {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(lienGroupe(url, code));
      setCopie(true);
      setTimeout(() => setCopie(false), 2000);
    } catch {
      // presse-papiers refuse : le lien reste affiche
    }
  }



  if (!ouvert) {
    return (
      <button
        type="button"
        onClick={() => setOuvert(true)}
        className={
          "absolute right-4 top-[6.5rem] flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold shadow-lg " +
          (code ? "bg-sky-400 text-slate-900" : "bg-black/60 text-white hover:bg-black/75")
        }
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <circle cx="9" cy="8" r="3" />
          <circle cx="17" cy="9" r="2.5" />
          <path d="M3 19c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5M15 14.2c3 .1 6 1.8 6 4.8" />
        </svg>
        {code || peutCreer ? t("groupe_bouton") : t("groupe_rejoindre_bouton")}
        {code && " · " + membres.length}
      </button>
    );
  }

  return (
    <div className="absolute inset-x-4 top-12 z-20 max-h-[calc(100%-4rem)] overflow-y-auto rounded-2xl bg-slate-900/95 p-4 text-sm text-white shadow-xl ring-1 ring-sky-400/60 sm:left-auto sm:w-96">
      <div className="mb-2 flex items-start justify-between gap-3">
        <h3 className="text-base font-bold text-white">{t("groupe_titre")}</h3>
        <button type="button" onClick={() => setOuvert(false)} aria-label={t("groupe_fermer")} className="rounded-full bg-white/15 px-2 text-white hover:bg-white/30">
          ✕
        </button>
      </div>

      {!code ? (
        codeValide !== null ? (
          // Etape 2 (rejoindre) : le code est bon, la personne ecrit son nom puis entre.
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (nom.trim()) connecter(codeValide);
            }}
          >
            <p className="text-slate-200">{t("groupe_invitation")}</p>
            <p className="mt-2 text-xs text-sky-200">
              {t("groupe_code")} : <span className="font-mono font-bold tracking-widest text-white">{codeValide}</span>
            </p>
            <label className="mt-3 block">
              <span className="text-xs font-semibold text-sky-200">{t("groupe_votre_nom")}</span>
              <input
                autoFocus
                value={nom}
                onChange={(e) => setNom(e.target.value)}
                maxLength={40}
                className="mt-1 w-full rounded bg-white px-2 py-1.5 text-slate-900"
              />
            </label>
            <button type="submit" disabled={!nom.trim()} className="mt-3 w-full rounded-lg bg-sky-400 px-4 py-2 font-semibold text-slate-900 hover:bg-sky-300 disabled:opacity-50">
              {t("groupe_entrer_visite")}
            </button>
            <button type="button" onClick={() => { setCodeValide(null); setCodeSaisi(""); }} className="mt-2 text-xs text-slate-300 underline hover:text-white">
              {t("groupe_autre_code")}
            </button>
          </form>
        ) : codeSaisi !== null || !peutCreer ? (
          // Etape 1 (rejoindre) : le code donne par l'admin.
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (codeGroupeValide(codeSaisi || "")) {
                setCodeValide(codeSaisi);
                setCodeSaisi(null);
              }
            }}
          >
            <p className="text-slate-200">{t("groupe_code_aide")}</p>
            <div className="mt-3 flex items-end gap-2">
              <label className="flex-1">
                <span className="text-xs font-semibold text-sky-200">{t("groupe_code")}</span>
                <input
                  autoFocus
                  value={codeSaisi || ""}
                  onChange={(e) => setCodeSaisi(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6))}
                  placeholder="ABC123"
                  className="mt-1 w-full rounded bg-white px-2 py-1.5 font-mono text-lg tracking-widest text-slate-900"
                />
              </label>
              <button type="submit" disabled={!codeGroupeValide(codeSaisi || "")} className="rounded bg-sky-400 px-4 py-2 font-semibold text-slate-900 hover:bg-sky-300 disabled:opacity-50">
                {t("groupe_continuer")}
              </button>
            </div>
            {peutCreer && (
              <button type="button" onClick={() => setCodeSaisi(null)} className="mt-2 text-xs text-slate-300 underline hover:text-white">
                {t("groupe_creer")}
              </button>
            )}
          </form>
        ) : (
          // Administrateur : creer le groupe (son nom, puis le lien a partager).
          <>
            <p className="text-slate-200">{t("groupe_explication")}</p>
            <label className="mt-3 block">
              <span className="text-xs font-semibold text-sky-200">{t("groupe_votre_nom")}</span>
              <input value={nom} onChange={(e) => setNom(e.target.value)} maxLength={40} className="mt-1 w-full rounded bg-white px-2 py-1.5 text-slate-900" />
            </label>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" onClick={() => connecter(nouveauCode())} className="rounded-lg bg-sky-400 px-3 py-2 font-semibold text-slate-900 hover:bg-sky-300">
                {t("groupe_creer")}
              </button>
              <button type="button" onClick={() => setCodeSaisi("")} className="rounded-lg bg-white/15 px-3 py-2 font-semibold text-white hover:bg-white/25">
                {t("groupe_rejoindre")}
              </button>
            </div>
          </>
        )
      ) : (
        <>
          <p className="text-xs font-semibold uppercase tracking-wide text-sky-300">{t("groupe_code")}</p>
          <p className="font-mono text-3xl font-bold tracking-[0.25em] text-white">{code}</p>
          <p className="mt-2 text-slate-200">{t("groupe_inviter")}</p>
          <p className="mt-1 break-all rounded bg-black/40 px-2 py-1 font-mono text-xs text-sky-100">{lienGroupe(url, code)}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <a
              href={"https://wa.me/?text=" + encodeURIComponent(t("groupe_partage_texte") + " " + lienGroupe(url, code))}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-lg bg-green-600 px-3 py-1.5 font-semibold text-white hover:bg-green-700"
            >
              {t("groupe_whatsapp")}
            </a>
            <button type="button" onClick={copierLien} className="rounded-lg bg-white/15 px-3 py-1.5 font-semibold text-white hover:bg-white/25">
              {copie ? t("groupe_copie") : t("groupe_copier")}
            </button>
          </div>

          <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-sky-300">
            {t("groupe_membres")} ({connecte ? membres.length : "…"})
          </p>
          {!connecte ? (
            <p className="mt-1 text-slate-200">{t("groupe_connexion")}</p>
          ) : (
            <ul className="mt-1 space-y-1">
              {membres.map((m) => (
                <li key={m.id} className="flex flex-wrap items-center gap-2 text-white">
                  {jeSuisAdmin && !m.admin && (
                    <button
                      type="button"
                      onClick={() => basculerParole(m.id)}
                      aria-label={(orateurs.has(m.id) ? t("groupe_parole_retirer") : t("groupe_parole_donner")) + " " + m.nom}
                      title={(orateurs.has(m.id) ? t("groupe_parole_retirer") : t("groupe_parole_donner")) + " " + m.nom}
                      className={"rounded px-1.5 py-0.5 text-sm " + (orateurs.has(m.id) ? "bg-green-600 text-white hover:bg-green-700" : "bg-white/15 text-white opacity-70 hover:bg-white/25 hover:opacity-100")}
                    >
                      🎤
                    </button>
                  )}
                  <span className="font-semibold">{m.nom}</span>
                  {m.id === monId && <span className="text-xs text-slate-300">({t("groupe_vous")})</span>}
                  <span className="rounded bg-white/10 px-1.5 text-xs text-sky-100">{m.casque ? t("groupe_casque") : t("groupe_ecran")}</span>
                  {orateurs.has(m.id) && <span className="rounded bg-green-600/30 px-1.5 text-xs text-green-100">🎤 {t("groupe_parole_oui")}</span>}
                  {m.main && !orateurs.has(m.id) && <span className="rounded bg-amber-400 px-1.5 text-xs font-semibold text-slate-950">✋ {t("groupe_main_levee")}</span>}
                  {!m.voix && <span className="text-xs text-slate-400">🔇</span>}
                </li>
              ))}
            </ul>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={basculerVoix}
              disabled={!connecte}
              className={"rounded-lg px-3 py-1.5 font-semibold disabled:opacity-50 " + (voixActive ? "bg-red-600 text-white hover:bg-red-700" : "bg-green-600 text-white hover:bg-green-700")}
            >
              {voixActive ? t("groupe_voix_couper") : t("groupe_voix_activer")}
            </button>
            {voixActive && jeParle && (
              <button type="button" onClick={basculerMonMicro} className={"rounded-lg px-3 py-1.5 font-semibold " + (micOuvert ? "bg-white/15 text-white hover:bg-white/25" : "bg-amber-400 text-slate-950 hover:bg-amber-300")}>
                {micOuvert ? t("groupe_micro_couper") : t("groupe_micro_ouvrir")}
              </button>
            )}
            {voixActive && !jeParle && !sansMicro && (
              <button
                type="button"
                onClick={() => voixRef.current?.leverMain(!mainLevee)}
                className={"rounded-lg px-3 py-1.5 font-semibold " + (mainLevee ? "bg-amber-400 text-slate-950 hover:bg-amber-300" : "bg-white/15 text-white hover:bg-white/25")}
              >
                {mainLevee ? t("groupe_main_baisser") : t("groupe_main_lever")}
              </button>
            )}
          </div>
          {voixActive && (
            <p className="mt-1 text-xs font-semibold text-sky-100">
              {sansMicro ? t("groupe_sans_micro") : jeParle ? t("groupe_vous_parlez") : t("groupe_ecoute_seule")}
            </p>
          )}
          <p className="mt-1 text-xs text-slate-300">{t("groupe_voix_note")}</p>
          {jeSuisAdmin && <p className="mt-1 text-xs text-slate-300">{t("groupe_parole_admin")}</p>}
          <p className="mt-2 rounded bg-amber-400/15 px-2 py-1 text-xs text-amber-100">👆 {t("groupe_fleche_aide")}</p>

          {peutCreer && visites.length > 0 && (
            <div className="mt-4 rounded-lg bg-white/10 p-3">
              <p className="font-semibold text-white">{t("groupe_emmener_titre")}</p>
              <p className="mt-1 text-xs text-slate-300">{t("groupe_emmener_note")}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {visites.map((v) => (
                  <button
                    key={v.adresse}
                    type="button"
                    onClick={() => emmenerDansLaVisite(v)}
                    disabled={!connecte || depart}
                    className="rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    {visites.length === 1 ? t("groupe_emmener") : v.nom}
                  </button>
                ))}
              </div>
            </div>
          )}

          {casque ? (
            <button
              type="button"
              onClick={() => connexionRef.current && onEntrer(connexionRef.current.groupe, voixActive ? voixRef.current || undefined : undefined)}
              disabled={!connecte}
              className="mt-4 w-full rounded-lg bg-blue-600 px-4 py-2.5 font-semibold text-white ring-2 ring-sky-300/70 hover:bg-blue-700 disabled:opacity-50"
            >
              {t("groupe_entrer")}
            </button>
          ) : (
            <p className="mt-4 rounded-lg bg-white/10 px-3 py-2 text-sky-100">{t("groupe_ecran_note")}</p>
          )}
          <button type="button" onClick={quitter} className="mt-3 text-xs font-semibold text-red-300 underline hover:text-red-200">
            {t("groupe_quitter")}
          </button>
        </>
      )}
      {depart && <p className="mt-3 rounded bg-emerald-500/20 px-2 py-1 text-emerald-100">{t("groupe_depart_visite")}</p>}
      {erreur && <p className="mt-3 rounded bg-red-500/20 px-2 py-1 text-red-100">{erreur}</p>}
    </div>
  );
}
