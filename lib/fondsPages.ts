import { ImageFond, ParametresSite } from "@/types";

// Pages qui peuvent avoir des images de fond qui defilent (Admin > Parametres > Fonds des pages).
export const PAGES_FOND = [
  { id: "accueil", nom: "Accueil" },
  { id: "maisons", nom: "Maisons" },
  { id: "hotels", nom: "Hôtels" },
  { id: "chambres", nom: "Chambres d'hôtel" },
  { id: "salles", nom: "Salles de fête" },
  { id: "partenaires", nom: "Partenaires" },
  { id: "recherche", nom: "Recherche" },
  { id: "contact", nom: "Contact" },
  { id: "fiches", nom: "Fiches des biens (maison, hôtel, salle, immeuble)" },
] as const;

export type PageFond = (typeof PAGES_FOND)[number]["id"];

// Anciennes listes d'images (avant les fonds par page) : reprises automatiquement.
function anciennesImages(p: ParametresSite, page: PageFond): string[] {
  if (page === "accueil") return p.imagesDiaporama;
  if (page === "maisons") return p.imagesDiaporamaMaisons.length ? p.imagesDiaporamaMaisons : p.imageMaisonsUrl ? [p.imageMaisonsUrl] : [];
  if (page === "hotels") return p.imagesDiaporamaHotels.length ? p.imagesDiaporamaHotels : p.imageHotelsUrl ? [p.imageHotelsUrl] : [];
  if (page === "salles") return p.imagesDiaporamaSalles.length ? p.imagesDiaporamaSalles : p.imageSallesUrl ? [p.imageSallesUrl] : [];
  return [];
}

export function imagesFond(p: ParametresSite | null | undefined, page: PageFond): ImageFond[] {
  if (!p) return [];
  const nouvelles = p.fondsPages?.[page];
  if (nouvelles) return nouvelles.filter((i) => i && i.url);
  return anciennesImages(p, page).filter(Boolean).map((url) => ({ url }));
}

// Toutes les pages, pour l'editeur de l'admin (anciennes images comprises).
export function tousLesFonds(p: ParametresSite): Record<string, ImageFond[]> {
  const resultat: Record<string, ImageFond[]> = {};
  for (const page of PAGES_FOND) resultat[page.id] = imagesFond(p, page.id);
  return resultat;
}
