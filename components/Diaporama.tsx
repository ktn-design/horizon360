"use client";

import { useEffect, useState } from "react";
import { imageOptimisee } from "@/lib/imageOptimisee";
import { useLanguage } from "@/lib/LanguageContext";
import { EtiquettePublicite } from "@/components/FondDefilant";
import { ImageFond } from "@/types";

// Diaporama sombre de l'accueil (Admin > Parametres > Fonds des pages > Accueil).
// Une image avec legende ou lien affiche l'etiquette « Publicite ».
export default function Diaporama({ images }: { images: ImageFond[] }) {
  const { langue } = useLanguage();
  const [indexActif, setIndexActif] = useState(0);

  useEffect(() => {
    if (images.length <= 1) return;
    const intervalle = setInterval(() => {
      setIndexActif((prev) => (prev + 1) % images.length);
    }, 6000);
    return () => clearInterval(intervalle);
  }, [images.length]);

  if (images.length === 0) return null;
  const courante = images[indexActif % images.length];

  return (
    <>
      <div style={{ position: "absolute", inset: 0, overflow: "hidden", zIndex: 0 }}>
        {images.map((image, i) => (
          <div
            key={image.url + i}
            style={{
              position: "absolute",
              inset: 0,
              backgroundImage: `linear-gradient(rgba(15,23,42,0.6), rgba(15,23,42,0.85)), url(${imageOptimisee(image.url, 1920)})`,
              backgroundSize: "cover",
              backgroundPosition: "center",
              opacity: i === indexActif % images.length ? 1 : 0,
              transition: "opacity 1.5s ease-in-out",
            }}
          />
        ))}
      </div>
      {(courante.legende || courante.lien) && <EtiquettePublicite image={courante} langue={langue} />}
    </>
  );
}
