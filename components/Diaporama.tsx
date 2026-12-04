"use client";

import { useEffect, useState } from "react";
import { imageOptimisee, srcSetOptimise } from "@/lib/imageOptimisee";
import { useLanguage } from "@/lib/LanguageContext";
import { EtiquettePublicite } from "@/components/FondDefilant";
import { ImageFond } from "@/types";

// Diaporama sombre de l'accueil (Admin > Parametres > Fonds des pages > Accueil).
// Une image avec legende ou lien affiche l'etiquette « Publicite ».
export default function Diaporama({ images }: { images: ImageFond[] }) {
  const { langue } = useLanguage();
  // atteint : plus grand rang deja affiche. Seules les images jusqu'a atteint + 1 sont
  // telechargees (l'image suivante se prepare pendant que la courante s'affiche).
  const [{ indexActif, atteint }, setEtat] = useState({ indexActif: 0, atteint: 0 });

  useEffect(() => {
    if (images.length <= 1) return;
    const intervalle = setInterval(() => {
      setEtat((e) => {
        const suivant = (e.indexActif + 1) % images.length;
        return { indexActif: suivant, atteint: Math.max(e.atteint, suivant) };
      });
    }, 6000);
    return () => clearInterval(intervalle);
  }, [images.length]);

  if (images.length === 0) return null;
  const courante = images[indexActif % images.length];

  return (
    <>
      <div style={{ position: "absolute", inset: 0, overflow: "hidden", zIndex: 0 }}>
        {images.map((image, i) =>
          i <= atteint + 1 ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={image.url + i}
              src={imageOptimisee(image.url, 1920)}
              srcSet={srcSetOptimise(image.url)}
              sizes="100vw"
              alt=""
              loading={i === 0 ? "eager" : "lazy"}
              fetchPriority={i === 0 ? "high" : "low"}
              decoding="async"
              style={{
                position: "absolute",
                inset: 0,
                width: "100%",
                height: "100%",
                objectFit: "cover",
                opacity: i === indexActif % images.length ? 1 : 0,
                transition: "opacity 1.5s ease-in-out",
              }}
            />
          ) : null
        )}
        <div style={{ position: "absolute", inset: 0, background: "linear-gradient(rgba(15,23,42,0.6), rgba(15,23,42,0.85))" }} />
      </div>
      {(courante.legende || courante.lien) && <EtiquettePublicite image={courante} langue={langue} />}
    </>
  );
}
