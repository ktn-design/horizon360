"use client";

import { useEffect, useRef, useState } from "react";
import { imageOptimisee } from "@/lib/imageOptimisee";
import { useLanguage } from "@/lib/LanguageContext";

// Galerie des photos d'un bien (fiche maison, salle, hotel, chambre) :
// grande photo avec fleches, compteur, glissement au doigt, vignettes et plein ecran.
export default function GaleriePhotos({ photos, titre, texteVide }: { photos: string[]; titre: string; texteVide: string }) {
  const { t } = useLanguage();
  const [active, setActive] = useState(0);
  const [pleinEcran, setPleinEcran] = useState(false);
  const departX = useRef<number | null>(null);
  const vignettes = useRef<HTMLDivElement>(null);
  const nb = photos.length;

  function aller(i: number) {
    if (nb === 0) return;
    setActive(((i % nb) + nb) % nb);
  }

  // La vignette active reste visible dans la bande.
  useEffect(() => {
    const el = vignettes.current?.children[active] as HTMLElement | undefined;
    el?.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
  }, [active]);

  useEffect(() => {
    if (!pleinEcran) return;
    function touche(e: KeyboardEvent) {
      if (e.key === "Escape") setPleinEcran(false);
      if (e.key === "ArrowRight") setActive((i) => (i + 1) % nb);
      if (e.key === "ArrowLeft") setActive((i) => (i - 1 + nb) % nb);
    }
    window.addEventListener("keydown", touche);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", touche);
      document.body.style.overflow = "";
    };
  }, [pleinEcran, nb]);

  const glissement = {
    onPointerDown: (e: React.PointerEvent) => {
      departX.current = e.clientX;
    },
    onPointerUp: (e: React.PointerEvent) => {
      if (departX.current === null) return;
      const dx = e.clientX - departX.current;
      departX.current = null;
      if (Math.abs(dx) > 50) aller(active + (dx < 0 ? 1 : -1));
    },
  };

  if (nb === 0) {
    return (
      <div className="mb-3 flex aspect-video items-center justify-center rounded-xl bg-white text-slate-500 shadow-sm ring-1 ring-slate-200">
        {texteVide}
      </div>
    );
  }

  return (
    <div className="mb-3">
      <div className="group relative aspect-video touch-pan-y select-none overflow-hidden rounded-xl bg-slate-900 shadow-sm ring-1 ring-slate-200" {...glissement}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          key={photos[active]}
          src={imageOptimisee(photos[active], 1200)}
          alt={titre + " - " + t("galerie_photo") + " " + (active + 1)}
          draggable={false}
          onClick={() => setPleinEcran(true)}
          className="h-full w-full cursor-zoom-in object-cover"
        />
        {nb > 1 && (
          <>
            <Fleche sens="precedent" onClick={() => aller(active - 1)} libelle={t("galerie_precedente")} />
            <Fleche sens="suivant" onClick={() => aller(active + 1)} libelle={t("galerie_suivante")} />
          </>
        )}
        <div className="pointer-events-none absolute bottom-3 left-3 flex gap-2">
          <span className="rounded-full bg-black/60 px-3 py-1 text-sm font-semibold text-white">
            📷 {active + 1} / {nb}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setPleinEcran(true)}
          className="absolute bottom-3 right-3 rounded-full bg-black/60 px-3 py-1 text-sm font-semibold text-white hover:bg-black/80"
        >
          ⛶ {t("galerie_plein_ecran")}
        </button>
      </div>

      {nb > 1 && (
        <div ref={vignettes} className="mt-2 flex gap-2 overflow-x-auto pb-1">
          {photos.map((photo, i) => (
            <button
              key={photo + i}
              type="button"
              onClick={() => setActive(i)}
              aria-label={t("galerie_photo") + " " + (i + 1)}
              className={
                "h-16 w-24 shrink-0 overflow-hidden rounded-lg border-2 transition " +
                (i === active ? "border-blue-600" : "border-transparent opacity-70 hover:opacity-100")
              }
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={imageOptimisee(photo, 256)} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      )}

      {pleinEcran && (
        <div className="fixed inset-0 z-50 flex flex-col bg-black/95 text-white" role="dialog" aria-modal="true">
          <div className="flex items-center justify-between p-4">
            <span className="font-semibold">
              {titre} · {active + 1} / {nb}
            </span>
            <button type="button" onClick={() => setPleinEcran(false)} className="rounded-full bg-white/15 px-4 py-2 text-white hover:bg-white/25" aria-label={t("galerie_fermer")}>
              ✕
            </button>
          </div>
          <div className="relative flex min-h-0 flex-1 touch-pan-y select-none items-center justify-center" {...glissement}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={imageOptimisee(photos[active], 1920)} alt="" draggable={false} className="max-h-full max-w-full object-contain" />
            {nb > 1 && (
              <>
                <Fleche sens="precedent" onClick={() => aller(active - 1)} libelle={t("galerie_precedente")} toujours />
                <Fleche sens="suivant" onClick={() => aller(active + 1)} libelle={t("galerie_suivante")} toujours />
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function Fleche({ sens, onClick, toujours, libelle }: { sens: "precedent" | "suivant"; onClick: () => void; toujours?: boolean; libelle: string }) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      onPointerUp={(e) => e.stopPropagation()}
      aria-label={libelle}
      className={
        "absolute top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-2xl text-slate-900 shadow-lg transition hover:bg-white " +
        (sens === "precedent" ? "left-3" : "right-3") +
        (toujours ? "" : " sm:opacity-0 sm:group-hover:opacity-100")
      }
    >
      {sens === "precedent" ? "‹" : "›"}
    </button>
  );
}
