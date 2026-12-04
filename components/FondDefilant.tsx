"use client";

import { useEffect, useMemo, useState } from "react";
import { getParametres } from "@/lib/store";
import { imagesFond, PageFond } from "@/lib/fondsPages";
import { imageOptimisee, srcSetOptimise } from "@/lib/imageOptimisee";
import { useLanguage } from "@/lib/LanguageContext";
import { ImageFond, ParametresSite } from "@/types";

// Parametres charges une seule fois par visite, partages par toutes les pages.
let parametresEnCours: Promise<ParametresSite> | null = null;
function chargerParametres() {
  if (!parametresEnCours) parametresEnCours = getParametres();
  return parametresEnCours;
}

const DUREE_IMAGE = 6000;

// Images qui defilent en fond de page (Admin > Parametres > Fonds des pages).
// A placer dans un <main className="relative isolate ..."> : le fond reste derriere le
// contenu, sous un voile aux couleurs du theme pour que le texte reste lisible.
// Une image avec legende ou lien affiche une petite etiquette « Publicite » cliquable.
export default function FondDefilant({
  page,
  parametres,
  voile = "normal",
}: {
  page: PageFond;
  // Deja charges par la page (sinon charges ici).
  parametres?: ParametresSite | null;
  // « leger » : image plus visible (listes) ; « fort » : texte long (fiches).
  voile?: "leger" | "normal" | "fort";
}) {
  const { langue } = useLanguage();
  const [charges, setCharges] = useState<ParametresSite | null>(null);
  // atteint : plus grand rang deja affiche ; on ne telecharge que jusqu'a atteint + 1.
  const [{ actif, atteint }, setEtat] = useState({ actif: 0, atteint: 0 });

  useEffect(() => {
    if (parametres !== undefined) return;
    let vivant = true;
    chargerParametres().then((p) => vivant && setCharges(p));
    return () => {
      vivant = false;
    };
  }, [parametres]);

  const source = parametres !== undefined ? parametres : charges;
  const images = useMemo(() => (source ? imagesFond(source, page) : []), [source, page]);

  useEffect(() => {
    if (images.length <= 1) return;
    const minuterie = setInterval(
      () =>
        setEtat((e) => {
          const suivant = (e.actif + 1) % images.length;
          return { actif: suivant, atteint: Math.max(e.atteint, suivant) };
        }),
      DUREE_IMAGE
    );
    return () => clearInterval(minuterie);
  }, [images.length]);

  if (images.length === 0) return null;

  const courante = images[actif % images.length];
  const opaciteVoile = voile === "leger" ? "80%" : voile === "fort" ? "100%" : "92%";

  return (
    <>
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        {images.map((img, i) =>
          i <= atteint + 1 ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={img.url + i}
              src={imageOptimisee(img.url, 1920)}
              srcSet={srcSetOptimise(img.url)}
              sizes="100vw"
              alt=""
              loading={i === 0 ? "eager" : "lazy"}
              fetchPriority={i === 0 ? "auto" : "low"}
              decoding="async"
              className="absolute inset-0 h-full w-full object-cover transition-[opacity,transform] ease-in-out"
              style={{
                opacity: i === actif % images.length ? 1 : 0,
                transform: i === actif % images.length ? "scale(1.06)" : "scale(1)",
                transitionDuration: "1.5s, " + (DUREE_IMAGE + 1500) + "ms",
              }}
            />
          ) : null
        )}
        <div className="absolute inset-0" style={{ background: `color-mix(in srgb, var(--theme-voile) ${opaciteVoile}, transparent)` }} />
      </div>

      {(courante.legende || courante.lien) && <EtiquettePublicite image={courante} langue={langue} />}
    </>
  );
}

export function EtiquettePublicite({ image, langue }: { image: ImageFond; langue: "fr" | "en" }) {
  const contenu = (
    <>
      <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-950">
        {langue === "en" ? "Ad" : "Publicité"}
      </span>
      {image.legende && <span className="max-w-[60vw] truncate sm:max-w-xs">{image.legende}</span>}
      {image.lien && <span aria-hidden="true">→</span>}
    </>
  );
  const classe =
    "fixed bottom-4 left-4 z-20 flex items-center gap-2 rounded-full bg-white/95 py-1.5 pl-1.5 pr-4 text-sm font-medium text-slate-900 shadow-lg ring-1 ring-slate-200 backdrop-blur transition";

  if (!image.lien) return <div className={classe}>{contenu}</div>;
  const externe = /^https?:\/\//i.test(image.lien);
  return (
    <a
      href={image.lien}
      target={externe ? "_blank" : undefined}
      rel={externe ? "noopener sponsored" : undefined}
      className={classe + " hover:-translate-y-0.5 hover:shadow-xl"}
    >
      {contenu}
    </a>
  );
}
