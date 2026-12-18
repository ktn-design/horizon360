"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { estAppMobile } from "@/lib/appMobile";
import { noterPage } from "@/lib/pagePrecedente";

// - Note la page precedente (bouton « Quitter la visite »).
// - Application Android : bouton Retour du telephone. A l'accueil, il ferme l'application ;
//   ailleurs, il revient a la page precedente (ou a l'accueil s'il n'y en a pas).
export default function NavigationApp() {
  const chemin = usePathname();
  const router = useRouter();
  const cheminRef = useRef(chemin);

  useEffect(() => {
    cheminRef.current = chemin;
    noterPage(chemin);
  }, [chemin]);

  useEffect(() => {
    if (!estAppMobile()) return;
    let retirer: (() => void) | undefined;
    let annule = false;
    (async () => {
      try {
        const { App } = await import("@capacitor/app");
        const ecouteur = await App.addListener("backButton", ({ canGoBack }) => {
          // Plein ecran (visite, maquette) : on en sort d'abord.
          if (document.fullscreenElement) {
            document.exitFullscreen().catch(() => {});
            return;
          }
          if (cheminRef.current === "/") App.exitApp();
          else if (canGoBack) window.history.back();
          else router.replace("/");
        });
        if (annule) ecouteur.remove();
        else retirer = () => ecouteur.remove();
      } catch {}
    })();
    return () => {
      annule = true;
      retirer?.();
    };
  }, [router]);

  return null;
}
