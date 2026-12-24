"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useLanguage } from "@/lib/LanguageContext";
import { distance3D, formaterMetres, milieu3D } from "@/lib/metre";
import { useAuth } from "@/lib/AuthContext";
import { chargerMonProfilAdmin } from "@/lib/sessionAdmin";
import { peutGuiderIci, type SectionAdmin } from "@/lib/permissions";
import PanneauGroupeHologramme from "./PanneauGroupeHologramme";
import { codeGroupeDepuisAdresse, type GroupeHolo } from "@/lib/groupeHologramme";
import type { VoixGroupe } from "@/lib/voixGroupe";
import { creerTableauFleches, nouvelleFleche, type Fleche, type TableauFleches } from "@/lib/flechesMaquette";
import { nouveauCodePilotage, presenterMaquette, suivreAgent, type EtatPilotage, type PiloteHologramme } from "@/lib/pilotageMaquette";

export interface RepereVisible {
  id: string;
  libelle: string;
  position: string;
  normal: string;
}

// Visite 360 ou l'admin d'une visite groupee peut emmener tout le groupe.
export interface VisiteDuGroupe {
  nom: string;
  adresse: string; // ex. /maisons/abc/visite
}

interface VisionneuseMaquette3DProps {
  url: string;
  visitesDuGroupe?: VisiteDuGroupe[];
  titre: string;
  // Afficher directement la maquette (page immeuble, apercu admin), sans bouton d'ouverture.
  ouverteDirectement?: boolean;
  // Reperes poses sur la maquette (ex. appartements d'un immeuble).
  reperes?: RepereVisible[];
  repereActif?: string;
  onClicRepere?: (id: string) => void;
  // Admin : clic sur la maquette pour poser un repere (position et orientation de la surface).
  onClicMaquette?: (position: string, normal: string) => void;
  hauteur?: string;
  // Sections d'administration dont les admins secondaires peuvent guider ici (le principal : partout).
  sectionsGuide?: SectionAdmin[];
  // Apercu dans un formulaire de l'administration : sans presentation ni visite groupee
  // (elles se font depuis le bouton « Faire visiter » du tableau de bord).
  apercu?: boolean;
}

// Element <model-viewer> (Google) : seules les proprietes et methodes utilisees ici.
type ElementModelViewer = HTMLElement & {
  autoRotate: boolean;
  cameraTarget: string;
  positionAndNormalFromPoint: (
    x: number,
    y: number
  ) => { position: { x: number; y: number; z: number; toString(): string }; normal: { x: number; y: number; z: number; toString(): string } } | null;
  queryHotspot: (nom: string) => { canvasPosition: { x: number; y: number }; facingCamera: boolean } | null;
};

// Balise <model-viewer> (composant web de Google) connue de TypeScript dans le JSX.
declare module "react" {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace JSX {
    interface IntrinsicElements {
      "model-viewer": React.DetailedHTMLProps<React.HTMLAttributes<HTMLElement>, HTMLElement> & {
        ref?: React.Ref<ElementModelViewer>;
        src?: string;
        alt?: string;
        [attribut: string]: unknown;
      };
    }
  }
}

const STYLES_REPERES = `
.fleche3d {
  display: flex; flex-direction: column; align-items: center; pointer-events: none;
  transform: translateY(-100%); animation: fleche3d-saut .8s ease-in-out infinite alternate;
}
.fleche3d-nom {
  padding: 2px 8px; border-radius: 999px; background: rgba(120, 53, 15, .92); color: #fef3c7;
  font: 700 12px system-ui, sans-serif; white-space: nowrap;
}
.fleche3d-pointe { color: #fbbf24; font-size: 26px; line-height: 1; text-shadow: 0 2px 6px rgba(0, 0, 0, .6); }
@keyframes fleche3d-saut { from { margin-top: -6px; } to { margin-top: 0; } }
.repere3d {
  display: flex; align-items: center; gap: 6px;
  padding: 5px 12px 5px 6px; border-radius: 999px;
  background: rgba(15, 23, 42, .78); border: 1px solid rgba(255, 255, 255, .55);
  color: #fff; font: 600 13px system-ui, sans-serif; white-space: nowrap; cursor: pointer;
  box-shadow: 0 4px 14px rgba(0, 0, 0, .35); transform: translateY(-50%);
  transition: background .2s, transform .2s, opacity .2s;
}
.repere3d::before {
  content: ""; width: 12px; height: 12px; border-radius: 999px;
  background: #3b82f6; box-shadow: 0 0 0 3px rgba(59, 130, 246, .35);
}
.repere3d:hover, .repere3d.actif { background: #2563eb; transform: translateY(-50%) scale(1.12); }
.repere3d.actif::before { background: #fff; }
.repere3d:not([data-visible]) { opacity: .35; }
.metre3d-point {
  position: relative; display: block; width: 16px; height: 16px; border-radius: 999px; padding: 0; pointer-events: none;
  background: radial-gradient(circle, #f0f9ff 0 30%, #38bdf8 32% 55%, rgba(14, 165, 233, .15) 58%);
  border: 1.5px solid #7dd3fc; box-shadow: 0 0 10px #38bdf8, 0 0 22px rgba(56, 189, 248, .6);
}
.metre3d-point::after {
  content: ""; position: absolute; inset: -9px; border-radius: 999px; border: 1.5px solid rgba(125, 211, 252, .8);
  animation: metre3d-onde 1.8s ease-out infinite;
}
@keyframes metre3d-onde { from { transform: scale(.5); opacity: 1; } to { transform: scale(1.5); opacity: 0; } }
.metre3d-cote {
  padding: 4px 12px; border-radius: 8px; pointer-events: none; white-space: nowrap;
  background: linear-gradient(180deg, rgba(8, 47, 73, .88), rgba(2, 6, 23, .9)); border: 1px solid rgba(56, 189, 248, .85);
  color: #e0f2fe; font: 700 13px var(--font-geist-mono), ui-monospace, monospace; letter-spacing: .06em;
  text-shadow: 0 0 8px rgba(56, 189, 248, .9); box-shadow: 0 0 14px rgba(56, 189, 248, .55), inset 0 0 12px rgba(56, 189, 248, .25);
}
.metre3d-flux { animation: metre3d-flux 0.9s linear infinite; }
@keyframes metre3d-flux { to { stroke-dashoffset: -36; } }
@media (prefers-reduced-motion: reduce) { .metre3d-flux, .metre3d-point::after { animation: none; } }
`;

// Maquette 3D (.glb) que le client fait tourner au doigt, zoome, et peut poser chez lui en
// realite augmentee sur telephone. L'afficheur (Google model-viewer, ~1 Mo) n'est telecharge
// qu'a l'ouverture : il ne ralentit jamais le reste du site.
// Fond de l'effet hologramme : halo bleu au sol et grille lumineuse sur fond nuit.
const FOND_HOLO =
  "radial-gradient(ellipse 60% 22% at 50% 82%, rgba(56, 189, 248, .35), transparent 70%), " +
  "linear-gradient(rgba(56, 189, 248, .10) 1px, transparent 1px), " +
  "linear-gradient(90deg, rgba(56, 189, 248, .10) 1px, #020617 1px)";

export default function VisionneuseMaquette3D({
  url,
  titre,
  ouverteDirectement,
  reperes = [],
  repereActif,
  onClicRepere,
  onClicMaquette,
  hauteur = "min(70vh, 560px)",
  visitesDuGroupe,
  sectionsGuide,
  apercu,
}: VisionneuseMaquette3DProps) {
  const sansVisites = !!onClicMaquette || !!apercu;
  const sectionsGuideCle = (sectionsGuide || []).join(",");
  const { t } = useLanguage();
  const [etat, setEtat] = useState<"fermee" | "chargement" | "prete" | "erreur">("fermee");
  const [progression, setProgression] = useState(0);
  const conteneur = useRef<HTMLDivElement>(null);
  const viewer = useRef<ElementModelViewer | null>(null);
  const onClicMaquetteRef = useRef(onClicMaquette);
  const debutAppui = useRef({ x: 0, y: 0 });
  // Metre : null = ferme, sinon les points poses (coordonnees du fichier, en metres).
  const { langue } = useLanguage();
  const [metre, setMetre] = useState<string[] | null>(null);
  // Effet hologramme a l'ecran : fond transparent sur une grille bleue, maquette lumineuse.
  const [holo, setHolo] = useState(false);
  // Casque (Meta Quest...) : « Hologramme dans ma piece » pose la maquette dans la vraie piece
  // (realite mixte, lib/hologrammeCasque.ts). Reserve aux casques : pas sur les telephones.
  const [casque, setCasque] = useState(false);
  const [arMessage, setArMessage] = useState<string | null>(null);

  useEffect(() => {
    if (etat !== "prete") return;
    let actif = true;
    import("@/lib/hologrammeCasque")
      .then((m) => m.hologrammeCasqueDisponible())
      .then((ok) => actif && setCasque(ok))
      .catch(() => {});
    return () => {
      actif = false;
    };
  }, [etat]);

  async function lancerHologramme() {
    setArMessage(null);
    try {
      const { lancerHologrammeCasque } = await import("@/lib/hologrammeCasque");
      await lancerHologrammeCasque(url, t, suivi ? piloteRef.current : undefined);
    } catch {
      setArMessage(t("maquette_ar_echec"));
    }
  }
  // Visite groupee : hologramme partage avec les autres casques du groupe.
  async function entrerHologrammeGroupe(groupe: GroupeHolo, voix?: VoixGroupe) {
    setArMessage(null);
    try {
      const { lancerHologrammeCasque } = await import("@/lib/hologrammeCasque");
      await lancerHologrammeCasque(url, t, undefined, groupe, voix);
    } catch {
      setArMessage(t("maquette_ar_echec"));
    }
  }

  // --- Pilotage de l'hologramme par un agent (administrateur connecte) -------------------
  // L'agent tourne/zoome la maquette ici ; le client, dans son casque, la voit bouger pareil.
  const { user } = useAuth();
  const [estAdmin, setEstAdmin] = useState(false);
  useEffect(() => {
    if (!user || etat !== "prete") return;
    let actif = true;
    chargerMonProfilAdmin()
      .then((p) => actif && setEstAdmin(peutGuiderIci(p, sectionsGuideCle.split(",").filter(Boolean) as SectionAdmin[])))
      .catch(() => {});
    return () => {
      actif = false;
    };
  }, [user, etat, sectionsGuideCle]);
  // replie : le code se range en petite etiquette des qu'un client est connecte (la maquette reste libre).
  const [presentation, setPresentation] = useState<{ code: string; clients: number; replie: boolean } | null>(null);
  const presentationRef = useRef<{ envoyer: (e: EtatPilotage) => void; envoyerFleche: (f: Omit<Fleche, "recu">) => void; arreter: () => void } | null>(null);

  // Fleches : pendant une visite guidee ou groupee, un clic sur la maquette montre un endroit
  // a tout le monde (une seule fleche a la fois, 20 s).
  const flechesRef = useRef<{ tableau: TableauFleches; envoyer: (f: Omit<Fleche, "recu">) => void; nom: string } | null>(null);
  const desabonnerFleches = useRef<(() => void) | null>(null);
  const [fleches, setFleches] = useState<Fleche[]>([]);
  const [flechesActives, setFlechesActives] = useState(false);
  function activerFleches(ctx: { tableau: TableauFleches; envoyer: (f: Omit<Fleche, "recu">) => void; nom: string } | null) {
    desabonnerFleches.current?.();
    desabonnerFleches.current = null;
    flechesRef.current = ctx;
    setFlechesActives(!!ctx);
    setFleches(ctx ? ctx.tableau.liste() : []);
    if (ctx) desabonnerFleches.current = ctx.tableau.abonner(() => setFleches([...ctx.tableau.liste()]));
  }
  const rayonDepart = useRef(1);
  const champDepart = useRef(45);
  const dernierEnvoi = useRef(0);
  const envoiDiffere = useRef<ReturnType<typeof setTimeout> | null>(null);

  function etatAgent(): EtatPilotage | null {
    const el = viewer.current as unknown as {
      getCameraOrbit?: () => { theta: number; phi: number; radius: number };
      getFieldOfView?: () => number;
      getCameraTarget?: () => { x: number; y: number; z: number };
    } | null;
    const o = el?.getCameraOrbit?.();
    if (!o) return null;
    // Zoom reel = rapprochement de la camera ET resserrement de l'objectif (champ de vision).
    const demiChamp = (d: number) => Math.tan((Math.max(1, d) * Math.PI) / 360);
    const champ = el?.getFieldOfView?.() || champDepart.current;
    const zoom = (rayonDepart.current * demiChamp(champDepart.current)) / (Math.max(0.001, o.radius) * demiChamp(champ));
    const c = el?.getCameraTarget?.();
    return { theta: o.theta, phi: o.phi, zoom, cible: c ? [c.x, c.y, c.z] : undefined };
  }
  // Envoi limite a ~12 par seconde (le dernier mouvement part toujours).
  const envoyerVueAgent = useCallback(() => {
    const p = presentationRef.current;
    if (!p) return;
    const maintenant = Date.now();
    if (envoiDiffere.current) clearTimeout(envoiDiffere.current);
    const envoyer = () => {
      dernierEnvoi.current = Date.now();
      const e = etatAgent();
      if (e) p.envoyer(e);
    };
    if (maintenant - dernierEnvoi.current > 80) envoyer();
    else envoiDiffere.current = setTimeout(envoyer, 80);
  }, []);

  function commencerPresentation() {
    const el = viewer.current;
    if (!el) return;
    el.autoRotate = false;
    const orbite = (el as unknown as { getCameraOrbit?: () => { radius: number } }).getCameraOrbit?.();
    rayonDepart.current = orbite?.radius || 1;
    champDepart.current = (el as unknown as { getFieldOfView?: () => number }).getFieldOfView?.() || 45;
    const code = nouveauCodePilotage();
    const tableauPresentation = creerTableauFleches();
    presentationRef.current = presenterMaquette(
      url,
      code,
      {
        // Premier client connecte : le code se range tout seul.
        onClients: (n) => setPresentation((p) => (p ? { ...p, clients: n, replie: p.replie || (n > 0 && p.clients === 0) } : p)),
        onArrivee: () => setTimeout(envoyerVueAgent, 300),
      },
      tableauPresentation
    );
    setPresentation({ code, clients: 0, replie: false });
    const p = presentationRef.current;
    activerFleches({ tableau: tableauPresentation, envoyer: (f) => p.envoyerFleche(f), nom: t("ensemble_guide_nom") });
  }
  function arreterPresentation() {
    presentationRef.current?.arreter();
    presentationRef.current = null;
    setPresentation(null);
    activerFleches(null);
  }

  // Cote client (casque) : suivre un agent avec son code.
  const piloteRef = useRef<PiloteHologramme>({ etat: null, numero: 0 });
  const [suivi, setSuivi] = useState<{ code: string; agent: boolean; termine?: boolean } | null>(null);
  const [saisieCode, setSaisieCode] = useState<string | null>(null);
  const quitterSuiviRef = useRef<(() => void) | null>(null);
  function rejoindreAgent() {
    const code = (saisieCode || "").replace(/\D/g, "");
    if (code.length !== 4) return;
    quitterSuiviRef.current?.();
    piloteRef.current = { etat: null, numero: 0, fleches: creerTableauFleches() };
    const pilote = piloteRef.current;
    activerFleches({ tableau: pilote.fleches!, envoyer: (f) => pilote.envoyerFleche?.(f), nom: t("maquette_fleche_client") });
    quitterSuiviRef.current = suivreAgent(url, code, piloteRef.current, {
      onAgent: (present) => setSuivi((s) => (s && !s.termine ? { ...s, agent: present } : s)),
      onFin: () => {
        setSuivi((s) => (s ? { ...s, agent: false, termine: true } : s));
        setTimeout(() => {
          quitterSuiviRef.current?.();
          quitterSuiviRef.current = null;
        }, 8000); // l'hologramme ouvert a le temps d'afficher « visite terminee »
      },
    });
    setSuivi({ code, agent: false });
    setSaisieCode(null);
  }
  function quitterAgent() {
    quitterSuiviRef.current?.();
    quitterSuiviRef.current = null;
    setSuivi(null);
    activerFleches(null);
  }
  // Fermeture de la page : on quitte les canaux.
  useEffect(
    () => () => {
      presentationRef.current?.arreter();
      quitterSuiviRef.current?.();
    },
    []
  );

  const metreRef = useRef(metre);
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    onClicMaquetteRef.current = onClicMaquette;
    metreRef.current = metre;
  });

  // Traits du metre : redessines a chaque mouvement de camera.
  const dessinerTraits = useCallback(() => {
    const el = viewer.current;
    const svg = svgRef.current;
    const points = metreRef.current || [];
    if (!el || !svg) return;
    const traits = svg.querySelectorAll("g.metre3d-trait");
    traits.forEach((trait, i) => {
      const a = el.queryHotspot("hotspot-metre-p" + i);
      const b = el.queryHotspot("hotspot-metre-p" + (i + 1));
      if (!a || !b || i + 1 >= points.length) {
        trait.setAttribute("visibility", "hidden");
        return;
      }
      trait.setAttribute("visibility", "visible");
      trait.querySelectorAll("line").forEach((ligne) => {
        ligne.setAttribute("x1", String(a.canvasPosition.x));
        ligne.setAttribute("y1", String(a.canvasPosition.y));
        ligne.setAttribute("x2", String(b.canvasPosition.x));
        ligne.setAttribute("y2", String(b.canvasPosition.y));
      });
    });
  }, []);

  useEffect(() => {
    // Apres l'ajout d'un point, model-viewer place les reperes a l'image suivante.
    const id = requestAnimationFrame(() => requestAnimationFrame(dessinerTraits));
    return () => cancelAnimationFrame(id);
  }, [metre, dessinerTraits]);

  async function ouvrir() {
    setEtat("chargement");
    try {
      await import("@google/model-viewer");
      setEtat("prete");
    } catch {
      setEtat("erreur");
    }
  }

  useEffect(() => {
    // Lien d'invitation a une visite groupee : la maquette s'ouvre d'elle-meme.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (ouverteDirectement || codeGroupeDepuisAdresse(url)) ouvrir();
  }, [ouverteDirectement, url]);

  // Appartement choisi (dans la liste) : la camera se tourne vers son repere.
  useEffect(() => {
    const el = viewer.current;
    const repere = reperes.find((r) => r.id === repereActif);
    if (!el || !repere) return;
    el.autoRotate = false;
    el.cameraTarget = repere.position;
  }, [repereActif, reperes, etat]);

  // Branche les ecouteurs une seule fois sur l element <model-viewer>.
  const brancherViewer = useCallback((el: ElementModelViewer | null) => {
    viewer.current = el;
    if (!el || el.dataset.ecoute) return;
    el.dataset.ecoute = "1";
    el.addEventListener("progress", (e) => setProgression(Math.round(((e as unknown as CustomEvent).detail?.totalProgress || 0) * 100)));
    el.addEventListener("error", () => setEtat("erreur"));
    // Clic (et non glissement pour tourner) sur la maquette : position de la surface touchee.
    el.addEventListener("pointerdown", (e) => (debutAppui.current = { x: e.clientX, y: e.clientY }));
    // Telephone : par defaut, un glissement vertical fait defiler la page (pan-y). Des que le
    // visiteur manipule la maquette, ses gestes suivants (meme rapides ou en diagonale) restent
    // a la maquette ; la page redevient defilable 4 s apres le dernier geste.
    let finManipulation: ReturnType<typeof setTimeout> | null = null;
    el.addEventListener("pointerdown", () => {
      if (finManipulation) clearTimeout(finManipulation);
      el.setAttribute("touch-action", "none");
    });
    const relacher = () => {
      if (finManipulation) clearTimeout(finManipulation);
      finManipulation = setTimeout(() => el.setAttribute("touch-action", "pan-y"), 4000);
    };
    el.addEventListener("pointerup", relacher);
    el.addEventListener("pointercancel", relacher);
    el.addEventListener("camera-change", dessinerTraits);
    el.addEventListener("camera-change", envoyerVueAgent);
    el.addEventListener("click", (e) => {
      if (Math.hypot(e.clientX - debutAppui.current.x, e.clientY - debutAppui.current.y) > 6) return;
      const point = el.positionAndNormalFromPoint(e.clientX, e.clientY);
      if (!point) return;
      if (metreRef.current !== null) {
        const position = point.position.toString();
        setMetre((m) => (m === null ? m : [...m, position]));
        return;
      }
      const ctx = flechesRef.current;
      if (ctx && !onClicMaquetteRef.current) {
        const { position: p, normal: n } = point;
        ctx.envoyer(nouvelleFleche([p.x, p.y, p.z], [n.x, n.y, n.z], ctx.nom));
        return;
      }
      onClicMaquetteRef.current?.(point.position.toString(), point.normal.toString());
    });
  }, [dessinerTraits, envoyerVueAgent]);

  function basculerMetre() {
    const el = viewer.current;
    if (el) el.autoRotate = false;
    setMetre(metre === null ? [] : null);
  }

  const totalMetre = (metre || []).reduce((total, p, i, liste) => (i === 0 ? 0 : total + distance3D(liste[i - 1], p)), 0);

  function pleinEcran() {
    const el = conteneur.current;
    if (!el) return;
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else el.requestFullscreen?.().catch(() => {});
  }

  if (etat === "fermee") {
    return (
      <button
        type="button"
        onClick={ouvrir}
        className="mt-3 flex w-full items-center justify-center gap-3 rounded-xl border border-blue-500/60 bg-slate-800 py-4 text-lg font-semibold text-white transition hover:bg-slate-700"
      >
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 2 3 7v10l9 5 9-5V7l-9-5z" />
          <path d="M3 7l9 5 9-5M12 12v10" />
        </svg>
        {t("maquette_voir")}
      </button>
    );
  }

  return (
    <div
      ref={conteneur}
      className="relative mt-3 overflow-hidden rounded-xl bg-slate-800"
      style={{ height: hauteur, background: holo ? FOND_HOLO : undefined, backgroundSize: holo ? "100% 100%, 36px 36px, 36px 36px" : undefined }}
    >
      <style>{STYLES_REPERES}</style>
      {etat === "erreur" && (
        <p className="flex h-full items-center justify-center p-6 text-center text-sm text-red-300">{t("maquette_erreur")}</p>
      )}

      {etat === "prete" && (
        <model-viewer
          ref={brancherViewer}
          src={url}
          alt={titre}
          camera-controls=""
          auto-rotate={onClicMaquette || repereActif || metre !== null ? undefined : ""}
          auto-rotate-delay="1500"
          interpolation-decay="45"
          touch-action="pan-y"
          min-camera-orbit="auto auto 1%"
          min-field-of-view="10deg"
          shadow-intensity="1"
          exposure="1"
          ar={false}
          loading="eager"
          style={{
            width: "100%",
            height: "100%",
            backgroundColor: holo ? "transparent" : "#1e293b",
            filter: holo ? "drop-shadow(0 0 10px rgba(56, 189, 248, .75)) saturate(.75) brightness(1.08)" : undefined,
            cursor: onClicMaquette || metre !== null ? "crosshair" : undefined }}
        >
          {fleches.map((f) => (
            <div
              key={f.id}
              slot={"hotspot-fleche-" + f.id}
              data-position={f.p.map((v) => v + "m").join(" ")}
              data-normal={f.n.map((v) => v + "m").join(" ")}
              className="fleche3d"
            >
              {f.nom && <span className="fleche3d-nom">{f.nom}</span>}
              <span className="fleche3d-pointe" aria-hidden="true">▼</span>
            </div>
          ))}
          {reperes.map((r) => (
            <button
              key={r.id}
              type="button"
              slot={"hotspot-" + r.id}
              data-position={r.position}
              data-normal={r.normal}
              data-visibility-attribute="visible"
              className={"repere3d" + (r.id === repereActif ? " actif" : "")}
              onClick={(e) => {
                e.stopPropagation();
                onClicRepere?.(r.id);
              }}
            >
              {r.libelle}
            </button>
          ))}
          {(metre || []).map((p, i) => (
            <span key={"p" + i} slot={"hotspot-metre-p" + i} data-position={p} className="metre3d-point" />
          ))}
          {(metre || []).slice(1).map((p, i) => (
            <span key={"c" + i} slot={"hotspot-metre-c" + i} data-position={milieu3D(metre![i], p)} className="metre3d-cote">
              {formaterMetres(distance3D(metre![i], p), langue, false)}
            </span>
          ))}
        </model-viewer>
      )}

      {(etat === "chargement" || (etat === "prete" && progression < 100)) && (
        <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-slate-700">
          <div className="h-full bg-blue-500 transition-all" style={{ width: Math.max(5, progression) + "%" }} />
        </div>
      )}
      {etat === "chargement" && (
        <p className="absolute inset-0 flex items-center justify-center text-sm text-slate-300">{t("maquette_chargement")}</p>
      )}

      {etat === "prete" && metre !== null && (
        <svg ref={svgRef} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
          {metre.slice(1).map((_, i) => (
            // Trait « laser » : halo bleu, coeur clair, energie qui circule.
            <g key={i} className="metre3d-trait" visibility="hidden">
              <line stroke="#0ea5e9" strokeWidth="14" strokeOpacity="0.28" strokeLinecap="round" style={{ filter: "blur(3px)" }} />
              <line stroke="#e0f2fe" strokeWidth="2.5" strokeLinecap="round" style={{ filter: "drop-shadow(0 0 4px #38bdf8)" }} />
              <line className="metre3d-flux" stroke="#38bdf8" strokeWidth="5" strokeDasharray="2 16" strokeLinecap="round" style={{ filter: "drop-shadow(0 0 6px #38bdf8)" }} />
            </g>
          ))}
        </svg>
      )}

      {etat === "prete" && (
        <>
          <button
            type="button"
            onClick={basculerMetre}
            aria-pressed={metre !== null}
            className={
              "absolute right-4 top-3 flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold shadow-lg " +
              (metre !== null ? "bg-yellow-300 text-slate-900" : "bg-black/60 text-white hover:bg-black/75")
            }
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M21.3 15.3a2.4 2.4 0 0 1 0 3.4l-2.6 2.6a2.4 2.4 0 0 1-3.4 0L2.7 8.7a2.41 2.41 0 0 1 0-3.4l2.6-2.6a2.41 2.41 0 0 1 3.4 0Z" />
              <path d="m14.5 12.5 2-2M11.5 9.5l2-2M8.5 6.5l2-2M17.5 15.5l2-2" />
            </svg>
            {t("visite_metre")}
          </button>
          <button
            type="button"
            onClick={() => setHolo(!holo)}
            aria-pressed={holo}
            className={
              "absolute right-4 top-14 flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold shadow-lg " +
              (holo ? "bg-sky-400 text-slate-900" : "bg-black/60 text-white hover:bg-black/75")
            }
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <ellipse cx="12" cy="19" rx="8" ry="2.5" />
              <path d="M12 3v12M8 6l4-3 4 3M7 12l5 3 5-3" />
            </svg>
            {t("maquette_holo")}
          </button>
          {estAdmin && !casque && !sansVisites && (
            presentation && presentation.replie ? (
              <div className="absolute bottom-4 left-4 flex items-center gap-2 rounded-lg bg-slate-900/90 px-3 py-2 text-sm text-white shadow-lg ring-1 ring-sky-400/60">
                <button
                  type="button"
                  onClick={() => setPresentation((p) => (p ? { ...p, replie: false } : p))}
                  className="flex items-center gap-2 font-semibold text-white"
                  aria-label={t("maquette_presenter_code")}
                >
                  <span className="font-mono tracking-widest">{presentation.code}</span>
                  <span className="text-xs text-sky-200">· {presentation.clients} 👤</span>
                </button>
                <button type="button" onClick={arreterPresentation} className="rounded-full bg-red-600 px-2.5 py-0.5 text-xs font-semibold text-white hover:bg-red-700">
                  {t("maquette_presenter_arreter")}
                </button>
              </div>
            ) : presentation ? (
              <div className="absolute left-4 top-12 max-w-[calc(100%-2rem)] rounded-xl bg-slate-900/95 px-4 py-3 text-white shadow-lg ring-1 ring-sky-400/60 sm:max-w-sm">
                <button
                  type="button"
                  onClick={() => setPresentation((p) => (p ? { ...p, replie: true } : p))}
                  aria-label={t("groupe_fermer")}
                  className="float-right ml-3 rounded-full bg-white/15 px-2 text-white hover:bg-white/30"
                >
                  ✕
                </button>
                <p className="text-xs font-semibold uppercase tracking-wide text-sky-300">{t("maquette_presenter_code")}</p>
                <p className="font-mono text-3xl font-bold tracking-[0.3em] text-white">{presentation.code}</p>
                <p className="mt-1 text-xs text-slate-200">{presentation.clients > 0 ? t("maquette_presenter_connecte") : t("maquette_presenter_attente")}</p>
                <button type="button" onClick={arreterPresentation} className="mt-2 rounded-full bg-red-600 px-3 py-1 text-xs font-semibold text-white hover:bg-red-700">
                  {t("maquette_presenter_arreter")}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={commencerPresentation}
                className="absolute bottom-4 left-4 flex items-center gap-2 rounded-lg bg-black/60 px-3 py-2 text-sm font-semibold text-white shadow-lg hover:bg-black/75"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M3 8a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v5a3 3 0 0 1-3 3h-3l-3-3-3 3H6a3 3 0 0 1-3-3z" />
                  <circle cx="8.5" cy="10.5" r="1.5" />
                  <circle cx="15.5" cy="10.5" r="1.5" />
                </svg>
                {t("maquette_presenter")}
              </button>
            )
          )}
          {casque && (
            <div className="absolute bottom-16 left-4 flex max-w-[calc(100%-2rem)] flex-wrap items-center gap-2">
              {suivi ? (
                <span className="flex items-center gap-2 rounded-lg bg-slate-900/90 px-3 py-2 text-sm font-semibold text-white ring-1 ring-sky-400/60">
                  {suivi.termine ? t("maquette_suivre_termine") : suivi.agent ? t("maquette_suivre_connecte") : t("maquette_suivre_attente")}
                  <button type="button" onClick={quitterAgent} aria-label="✕" className="rounded-full bg-white/15 px-2 text-white hover:bg-white/30">
                    ✕
                  </button>
                </span>
              ) : saisieCode !== null ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    rejoindreAgent();
                  }}
                  className="flex items-center gap-2 rounded-lg bg-slate-900/90 px-3 py-2 ring-1 ring-sky-400/60"
                >
                  <input
                    autoFocus
                    inputMode="numeric"
                    maxLength={4}
                    value={saisieCode}
                    onChange={(e) => setSaisieCode(e.target.value.replace(/\D/g, ""))}
                    placeholder={t("maquette_suivre_code")}
                    className="w-32 rounded bg-white px-2 py-1 font-mono text-lg tracking-widest text-slate-900"
                  />
                  <button type="submit" className="rounded bg-sky-500 px-3 py-1 text-sm font-semibold text-slate-900 hover:bg-sky-400">
                    {t("maquette_suivre_ok")}
                  </button>
                </form>
              ) : (
                <button type="button" onClick={() => setSaisieCode("")} className="rounded-lg bg-black/60 px-3 py-2 text-sm font-semibold text-white hover:bg-black/75">
                  {t("maquette_suivre")}
                </button>
              )}
            </div>
          )}
          {casque && (
            <button
              type="button"
              onClick={lancerHologramme}
              className="absolute bottom-4 left-4 flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-lg ring-2 ring-sky-300/70 hover:bg-blue-700"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 3 5 7v8l7 4 7-4V7l-7-4z" />
                <path d="M5 7l7 4 7-4M12 11v8" />
                <ellipse cx="12" cy="21" rx="8" ry="1.6" />
              </svg>
              <span className="flex flex-col items-start leading-tight">
                <span className="text-[11px] font-medium text-sky-100">{t("maquette_ar_seul")}</span>
                {t("maquette_ar")}
              </span>
            </button>
          )}
          {!sansVisites && <PanneauGroupeHologramme url={url} casque={casque} peutCreer={estAdmin}
              visites={visitesDuGroupe}
              onEntrer={entrerHologrammeGroupe}
              onGroupe={(g) => activerFleches(g ? { tableau: g.fleches, envoyer: g.envoyerFleche, nom: g.monNom } : null)}
            />}
          {arMessage && (
            <div className="absolute inset-x-4 bottom-16 flex items-start gap-3 rounded-xl bg-slate-900/95 px-4 py-3 text-sm text-white ring-1 ring-sky-400/60">
              <p className="flex-1 text-white">{arMessage}</p>
              <button type="button" onClick={() => setArMessage(null)} aria-label="OK" className="rounded-full bg-white/15 px-2 text-white hover:bg-white/30">
                ✕
              </button>
            </div>
          )}
          {metre !== null && (
            <div className="absolute bottom-16 left-1/2 flex max-w-[calc(100%-2rem)] -translate-x-1/2 flex-wrap items-center justify-center gap-2 rounded-2xl bg-slate-900/90 px-4 py-2 text-white ring-1 ring-yellow-300/60">
              <span className="text-sm font-bold text-white">
                {metre.length < 2 ? t("visite_metre_consigne_3d") : t("visite_metre_total") + " : " + formaterMetres(totalMetre, langue, false)}
              </span>
              {metre.length > 0 && (
                <button type="button" onClick={() => setMetre([])} className="rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-white hover:bg-white/30">
                  {t("visite_metre_effacer")}
                </button>
              )}
              <button type="button" onClick={() => setMetre(null)} className="rounded-full bg-yellow-300 px-3 py-1 text-xs font-semibold text-slate-900 hover:bg-yellow-400">
                {t("visite_metre_terminer")}
              </button>
            </div>
          )}
          <p className="pointer-events-none absolute left-4 top-3 rounded bg-black/40 px-2 py-1 text-xs text-slate-200">{flechesActives ? t("maquette_fleche_aide") : t("maquette_aide")}</p>
          <button
            type="button"
            onClick={pleinEcran}
            aria-label={t("maquette_plein_ecran")}
            className="absolute bottom-4 right-4 rounded-lg bg-black/50 p-2 text-white hover:bg-black/70"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3" />
            </svg>
          </button>
        </>
      )}
    </div>
  );
}
