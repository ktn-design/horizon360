"use client";

// Statistiques des visites 360 : pieces vues, clics, publicites (route /api/evenement-visite).
// Envoi groupe toutes les 3 secondes (et a la fermeture de la page), jamais bloquant.
export type EvenementVisite =
  | "vue_piece"
  | "clic_objet"
  | "clic_hologramme"
  | "clic_video"
  | "clic_lien"
  | "lecture_youtube"
  | "affichage_pub"
  | "clic_pub"
  | "vr"
  | "ensemble"
  | "guide_question"
  | "partage"
  | "metre";

export interface BienStats {
  type: "maison" | "hotel" | "salle" | "chambre";
  id: string;
}

interface Details {
  piece?: string;
  repere?: string;
  libelle?: string;
  annonceur?: string;
}

let fileAttente: Record<string, unknown>[] = [];
let minuteur: ReturnType<typeof setTimeout> | null = null;
// Une meme piece (ou publicite) vue plusieurs fois pendant la visite ne compte qu'une fois.
const dejaVus = new Set<string>();

function appareilInterne(): boolean {
  try {
    return localStorage.getItem("h360_interne") === "1";
  } catch {
    return false;
  }
}

function visiteur(): string | undefined {
  try {
    return localStorage.getItem("h360_visiteur") || undefined;
  } catch {
    return undefined;
  }
}

function envoyer() {
  minuteur = null;
  if (fileAttente.length === 0) return;
  const lot = fileAttente.slice(0, 20);
  fileAttente = fileAttente.slice(20);
  fetch("/api/evenement-visite", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(lot), keepalive: true }).catch(() => {});
  if (fileAttente.length) minuteur = setTimeout(envoyer, 500);
}

if (typeof window !== "undefined") {
  window.addEventListener("pagehide", envoyer);
}

export function noterEvenement(bien: BienStats | undefined, evenement: EvenementVisite, details: Details = {}) {
  if (!bien || typeof window === "undefined" || appareilInterne()) return;
  if (evenement === "vue_piece" || evenement === "affichage_pub") {
    const cle = bien.id + "|" + evenement + "|" + (details.piece || "") + "|" + (details.repere || "");
    if (dejaVus.has(cle)) return;
    dejaVus.add(cle);
  }
  fileAttente.push({ bienType: bien.type, bienId: bien.id, evenement, visiteur: visiteur(), ...details });
  if (!minuteur) minuteur = setTimeout(envoyer, 3000);
}
