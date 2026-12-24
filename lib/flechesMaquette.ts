"use client";

// Fleches posees sur la maquette pendant une visite guidee ou groupee : un participant montre un
// endroit (un balcon, un appartement...), tout le monde voit une fleche a cet endroit avec son nom,
// pendant quelques secondes. Position et normale dans les coordonnees du fichier de la maquette :
// la fleche reste au bon endroit quelle que soit la rotation ou la taille de chacun.

export const DUREE_FLECHE = 20000; // ms

export interface Fleche {
  id: string;
  p: number[]; // point vise (x, y, z)
  n: number[]; // normale de la surface touchee
  nom: string;
  recu: number; // performance.now() a la reception
}

export interface TableauFleches {
  liste: () => Fleche[];
  ajouter: (f: Omit<Fleche, "recu">) => void;
  abonner: (fn: () => void) => () => void;
}

export function creerTableauFleches(): TableauFleches {
  let fleches: Fleche[] = [];
  const abonnes = new Set<() => void>();
  const prevenir = () => abonnes.forEach((fn) => fn());
  let minuteur: ReturnType<typeof setInterval> | null = null;
  function nettoyer() {
    const maintenant = performance.now();
    const avant = fleches.length;
    fleches = fleches.filter((f) => maintenant - f.recu < DUREE_FLECHE);
    if (fleches.length !== avant) prevenir();
    if (fleches.length === 0 && minuteur) {
      clearInterval(minuteur);
      minuteur = null;
    }
  }
  return {
    liste: () => fleches,
    ajouter: (f) => {
      // Une seule fleche a la fois sur la maquette : la nouvelle (de n'importe qui) remplace l'ancienne.
      fleches = [{ ...f, recu: performance.now() }];
      prevenir();
      if (!minuteur) minuteur = setInterval(nettoyer, 1000);
    },
    abonner: (fn) => {
      abonnes.add(fn);
      return () => abonnes.delete(fn);
    },
  };
}

function nombres(v: unknown, n: number): number[] | null {
  return Array.isArray(v) && v.length === n && v.every((x) => typeof x === "number" && Number.isFinite(x)) ? (v as number[]) : null;
}

// Message recu du reseau -> fleche validee (ou null).
export function lireFleche(payload: unknown): Omit<Fleche, "recu"> | null {
  const d = payload as { id?: unknown; p?: unknown; n?: unknown; nom?: unknown } | null;
  const p = nombres(d?.p, 3);
  const n = nombres(d?.n, 3);
  if (!d || typeof d.id !== "string" || !p || !n) return null;
  return { id: d.id.slice(0, 40), p, n, nom: typeof d.nom === "string" ? d.nom.slice(0, 40) : "" };
}

export function nouvelleFleche(p: number[], n: number[], nom: string): Omit<Fleche, "recu"> {
  const r = (v: number) => Math.round(v * 1e4) / 1e4;
  return { id: crypto.randomUUID(), p: p.map(r), n: n.map(r), nom: nom.slice(0, 40) };
}
