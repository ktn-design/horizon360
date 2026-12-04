"use client";

import { useSyncExternalStore } from "react";
import { themeParId } from "@/lib/themes";

// Theme actif = attribut data-theme de <html> (pose par app/layout.tsx, puis change en
// direct par Admin > Parametres). Les decorations suivent sans recharger la page.
function abonner(rappel: () => void) {
  const observateur = new MutationObserver(rappel);
  observateur.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => observateur.disconnect();
}

export function useThemeActif(): string {
  return useSyncExternalStore(
    abonner,
    () => document.documentElement.getAttribute("data-theme") || "",
    () => ""
  );
}

// Animation plein ecran du theme : neige (Noel), confettis bleu / rouge / jaune (RDC).
export default function DecorationsTheme() {
  const theme = themeParId(useThemeActif());
  if (theme.decoration === "neige") return <Neige />;
  if (theme.decoration === "confettis_rdc") return <Confettis couleurs={["#007fff", "#ce1021", "#f7d618"]} />;
  return null;
}

// Positions calculees a partir de l'index : identiques a chaque affichage.
function Neige({ nombre = 45 }: { nombre?: number }) {
  return (
    <div aria-hidden="true">
      {Array.from({ length: nombre }, (_, i) => (
        <span
          key={i}
          className="flocon"
          style={{
            left: ((i * 37) % 100) + "vw",
            fontSize: 0.7 + ((i * 13) % 10) / 8 + "rem",
            animationDuration: 8 + ((i * 7) % 12) + "s",
            animationDelay: -((i * 11) % 20) + "s",
            opacity: 0.6 + ((i * 3) % 5) / 12,
          }}
        >
          ❄
        </span>
      ))}
    </div>
  );
}

function Confettis({ couleurs, nombre = 36 }: { couleurs: string[]; nombre?: number }) {
  return (
    <div aria-hidden="true">
      {Array.from({ length: nombre }, (_, i) => (
        <span
          key={i}
          className="confetti"
          style={{
            left: ((i * 29) % 100) + "vw",
            background: couleurs[i % couleurs.length],
            animationDuration: 7 + ((i * 5) % 9) + "s",
            animationDelay: -((i * 13) % 16) + "s",
            opacity: 0.85,
          }}
        />
      ))}
    </div>
  );
}

// Petit embleme anime a cote du nom du site (barre de menu).
export function EmblemeTheme() {
  const theme = themeParId(useThemeActif());
  if (theme.embleme === "sapin") return <SapinAnime />;
  if (theme.embleme === "drapeau_rdc") return <DrapeauRDC />;
  return null;
}

function SapinAnime() {
  return (
    <svg viewBox="0 0 40 48" className="sapin-anime inline-block h-8 w-7 align-middle" role="img" aria-label="Sapin de Noël">
      <polygon points="20,2 22.4,7 28,7.4 23.6,10.8 25.2,16 20,13 14.8,16 16.4,10.8 12,7.4 17.6,7" fill="#facc15" />
      <polygon points="20,10 31,24 25,24 35,36 5,36 15,24 9,24" fill="#16a34a" stroke="#14532d" strokeWidth="1" />
      <rect x="17" y="36" width="6" height="8" rx="1" fill="#92400e" />
      <circle className="lumiere" cx="16" cy="21" r="1.8" fill="#ef4444" />
      <circle className="lumiere" cx="24" cy="23" r="1.8" fill="#facc15" />
      <circle className="lumiere" cx="20" cy="28" r="1.8" fill="#60a5fa" />
      <circle className="lumiere" cx="13" cy="32" r="1.8" fill="#facc15" />
      <circle className="lumiere" cx="27" cy="32" r="1.8" fill="#ef4444" />
      <circle className="lumiere" cx="20" cy="34" r="1.6" fill="#f472b6" />
    </svg>
  );
}

// Drapeau de la RDC : fond bleu ciel, etoile jaune, bande rouge liseree de jaune.
function DrapeauRDC() {
  return (
    <svg viewBox="0 0 40 30" className="drapeau-anime inline-block h-6 w-8 align-middle drop-shadow" role="img" aria-label="Drapeau de la RDC">
      <rect width="40" height="30" rx="2" fill="#007fff" />
      <polygon points="0,30 0,24.5 33,0 40,0 40,5.5 7,30" fill="#f7d618" />
      <polygon points="0,30 0,27 36.5,0 40,0 40,3 3.5,30" fill="#ce1021" />
      <polygon points="8,2.5 9.4,6.6 13.6,6.6 10.2,9.1 11.5,13.2 8,10.6 4.5,13.2 5.8,9.1 2.4,6.6 6.6,6.6" fill="#f7d618" />
    </svg>
  );
}
