"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useLanguage } from "@/lib/LanguageContext";
import { estAppMobile } from "@/lib/appMobile";
import { distance3D, formaterMetres, milieu3D } from "@/lib/metre";

export interface RepereVisible {
  id: string;
  libelle: string;
  position: string;
  normal: string;
}

interface VisionneuseMaquette3DProps {
  url: string;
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
}

// Element <model-viewer> (Google) : seules les proprietes et methodes utilisees ici.
type ElementModelViewer = HTMLElement & {
  autoRotate: boolean;
  cameraTarget: string;
  positionAndNormalFromPoint: (x: number, y: number) => { position: { toString(): string }; normal: { toString(): string } } | null;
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
}: VisionneuseMaquette3DProps) {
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
  // (Dans un casque ou sur Android, le bouton « Hologramme dans ma piece » pose la vraie
  // maquette dans la piece, filmee par les cameras : realite mixte de model-viewer.)
  const [holo, setHolo] = useState(false);
  // Application Android : sa fenetre n'a pas acces a la camera pour la realite augmentee.
  // Le bouton ouvre donc la maquette dans Chrome (page /hologramme), ou elle fonctionne.
  const dansApp = etat === "prete" && estAppMobile();
  // Realite augmentee (camera) : bouton toujours visible sur telephone/casque, avec un message
  // clair si elle ne peut pas demarrer (au lieu d'un bouton cache ou qui ne fait rien).
  const [arPossible, setArPossible] = useState(false);
  const [arMessage, setArMessage] = useState<string | null>(null);
  const tactile = etat === "prete" && typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;

  function lancerAR() {
    const el = viewer.current as (ElementModelViewer & { canActivateAR?: boolean; activateAR?: () => Promise<void> }) | null;
    if (!el) return;
    if (!el.canActivateAR || !el.activateAR) {
      setArMessage(t("maquette_ar_indispo"));
      return;
    }
    setArMessage(t("maquette_ar_lancement"));
    // Une maquette peut etre enorme (fichier en centimetres, ville entiere : la maquette de test
    // fait ~550 m) : en realite augmentee, on se retrouvait dedans (telephone) ou elle etait
    // posee a plus de 500 m (casque). On la ramene AVANT d'ouvrir la camera a une maquette
    // d'environ 1 m, puis on recalcule son centre (updateFraming) : sans cela, elle etait
    // placee a l'ancien centre, a des dizaines de metres.
    const mv = el as unknown as { scale: string; getDimensions?: () => { x: number; y: number; z: number }; updateFraming?: () => Promise<void> };
    const d = mv.getDimensions?.();
    const plusGrand = d ? Math.max(d.x, d.y, d.z) : 0;
    (async () => {
      try {
        if (plusGrand > 1.2) {
          const k = (1 / plusGrand).toPrecision(4);
          mv.scale = k + " " + k + " " + k;
          await new Promise((r) => setTimeout(r, 60));
          await mv.updateFraming?.();
        }
        await el.activateAR!();
      } catch {
        setArMessage(t("maquette_ar_echec"));
      }
    })();
  }

  async function hologrammeDansChrome() {
    const adresse = location.origin + "/hologramme?src=" + encodeURIComponent(url) + "&titre=" + encodeURIComponent(titre || "");
    try {
      const { Browser } = await import("@capacitor/browser");
      await Browser.open({ url: adresse });
    } catch {
      window.open(adresse, "_blank");
    }
  }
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
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (ouverteDirectement) ouvrir();
  }, [ouverteDirectement]);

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
    const majAR = () => setArPossible(!!(el as unknown as { canActivateAR?: boolean }).canActivateAR);
    el.addEventListener("load", () => setTimeout(majAR, 300));
    el.addEventListener("ar-status", (e) => {
      const statut = (e as unknown as CustomEvent).detail?.status;
      const mv = el as unknown as { scale: string; updateFraming?: () => Promise<void> };
      if (statut === "failed") setArMessage(t("maquette_ar_echec"));
      else if (statut === "session-started") setArMessage(null);
      // Hors realite augmentee : taille d'origine (le metre mesure en vraies dimensions).
      if ((statut === "not-presenting" || statut === "failed") && mv.scale !== "1 1 1") {
        mv.scale = "1 1 1";
        setTimeout(() => mv.updateFraming?.(), 60);
      }
      majAR();
    });
    // Clic (et non glissement pour tourner) sur la maquette : position de la surface touchee.
    el.addEventListener("pointerdown", (e) => (debutAppui.current = { x: e.clientX, y: e.clientY }));
    el.addEventListener("camera-change", dessinerTraits);
    el.addEventListener("click", (e) => {
      if (Math.hypot(e.clientX - debutAppui.current.x, e.clientY - debutAppui.current.y) > 6) return;
      const point = el.positionAndNormalFromPoint(e.clientX, e.clientY);
      if (!point) return;
      if (metreRef.current !== null) {
        const position = point.position.toString();
        setMetre((m) => (m === null ? m : [...m, position]));
        return;
      }
      onClicMaquetteRef.current?.(point.position.toString(), point.normal.toString());
    });
  }, [dessinerTraits, t]);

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
          interpolation-decay="120"
          touch-action="pan-y"
          shadow-intensity="1"
          exposure="1"
          // Vrai booleen : React 19 passe la valeur a la propriete « ar » de model-viewer ;
          // une chaine vide y valait « faux », et la realite augmentee n'etait jamais activee.
          ar={!dansApp}
          ar-modes="webxr scene-viewer quick-look"
          loading="eager"
          style={{
            width: "100%",
            height: "100%",
            backgroundColor: holo ? "transparent" : "#1e293b",
            filter: holo ? "drop-shadow(0 0 10px rgba(56, 189, 248, .75)) saturate(.75) brightness(1.08)" : undefined,
            cursor: onClicMaquette || metre !== null ? "crosshair" : undefined }}
        >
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
          {/* Bouton AR par defaut de model-viewer masque : le notre (ci-dessous) explique les echecs. */}
          <span slot="ar-button" style={{ display: "none" }} />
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
          {!dansApp && (arPossible || tactile) && (
            <button
              type="button"
              onClick={lancerAR}
              className="absolute bottom-4 left-4 flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-lg ring-2 ring-sky-300/70 hover:bg-blue-700"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 3 5 7v8l7 4 7-4V7l-7-4z" />
                <path d="M5 7l7 4 7-4M12 11v8" />
                <ellipse cx="12" cy="21" rx="8" ry="1.6" />
              </svg>
              {t("maquette_ar")}
            </button>
          )}
          {arMessage && (
            <div className="absolute inset-x-4 bottom-16 flex items-start gap-3 rounded-xl bg-slate-900/95 px-4 py-3 text-sm text-white ring-1 ring-sky-400/60">
              <p className="flex-1 text-white">{arMessage}</p>
              <button type="button" onClick={() => setArMessage(null)} aria-label="OK" className="rounded-full bg-white/15 px-2 text-white hover:bg-white/30">
                ✕
              </button>
            </div>
          )}
          {dansApp && (
            <button
              type="button"
              onClick={hologrammeDansChrome}
              className="absolute bottom-4 left-4 flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-lg ring-2 ring-sky-300/70 hover:bg-blue-700"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 3 5 7v8l7 4 7-4V7l-7-4z" />
                <path d="M5 7l7 4 7-4M12 11v8" />
                <ellipse cx="12" cy="21" rx="8" ry="1.6" />
              </svg>
              {t("maquette_ar")}
            </button>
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
          <p className="pointer-events-none absolute left-4 top-3 rounded bg-black/40 px-2 py-1 text-xs text-slate-200">{t("maquette_aide")}</p>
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
