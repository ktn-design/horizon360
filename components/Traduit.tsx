"use client";

import { useEffect, useState } from "react";
import { useLanguage } from "@/lib/LanguageContext";

// Textes saisis en francais par les administrateurs (titres, descriptions...) : en anglais,
// ils sont traduits automatiquement (app/api/traduire), une seule fois par visiteur grace a
// la memoire du navigateur. En francais, rien ne change.

const CLE_MEMOIRE = "h360_traductions_v1";
let memoire: Map<string, string> | null = null;

function lireMemoire(): Map<string, string> {
  if (memoire) return memoire;
  memoire = new Map();
  try {
    const brut = localStorage.getItem(CLE_MEMOIRE);
    if (brut) for (const [fr, en] of JSON.parse(brut) as [string, string][]) memoire.set(fr, en);
  } catch {
    // memoire illisible : on repart de zero
  }
  return memoire;
}

function enregistrerMemoire() {
  try {
    // Garde les 400 dernieres traductions (le navigateur limite la place disponible).
    const entrees = [...lireMemoire().entries()].slice(-400);
    localStorage.setItem(CLE_MEMOIRE, JSON.stringify(entrees));
  } catch {
    // memoire pleine : sans consequence
  }
}

// Demandes regroupees : tous les textes d'une page partent en un seul appel.
const enAttente = new Map<string, Promise<void>>();
let lot: { texte: string; fin: () => void }[] = [];
let minuteur: ReturnType<typeof setTimeout> | null = null;

async function envoyerLot() {
  minuteur = null;
  const courant = lot.slice(0, 40);
  lot = lot.slice(40);
  if (lot.length) minuteur = setTimeout(envoyerLot, 0);
  try {
    const reponse = await fetch("/api/traduire", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ textes: courant.map((e) => e.texte) }),
    });
    const data = (await reponse.json()) as { traductions?: string[] };
    if (Array.isArray(data.traductions)) {
      courant.forEach((e, i) => {
        const en = data.traductions![i];
        if (typeof en === "string" && en.trim()) lireMemoire().set(e.texte, en);
      });
      enregistrerMemoire();
    }
  } catch {
    // reseau : le texte reste en francais
  }
  for (const e of courant) {
    enAttente.delete(e.texte);
    e.fin();
  }
}

function demander(texte: string): Promise<void> {
  const existante = enAttente.get(texte);
  if (existante) return existante;
  const promesse = new Promise<void>((fin) => {
    lot.push({ texte, fin });
    if (!minuteur) minuteur = setTimeout(envoyerLot, 40);
  });
  enAttente.set(texte, promesse);
  return promesse;
}

export function useTraduit(texte?: string | null): string {
  const { langue } = useLanguage();
  const [, setVersion] = useState(0);
  const propre = (texte || "").trim();
  const anglais = langue === "en" && propre.length > 1;
  const connu = anglais ? lireMemoire().get(propre) : undefined;
  useEffect(() => {
    if (!anglais || connu !== undefined) return;
    let actif = true;
    demander(propre).then(() => actif && setVersion((v) => v + 1));
    return () => {
      actif = false;
    };
  }, [anglais, connu, propre]);
  if (!anglais) return texte || "";
  return connu ?? texte ?? "";
}

// Affiche un texte saisi par l'administrateur, traduit si le visiteur lit en anglais.
export default function Traduit({ texte }: { texte?: string | null }) {
  return <>{useTraduit(texte)}</>;
}
