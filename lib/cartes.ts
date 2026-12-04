// Cartes GPS (MapLibre) : fonds de carte gratuits, sans cle.
// - Plan : OpenFreeMap « liberty » (OpenStreetMap), avec batiments en 3D quand on incline.
// - Satellite : images Esri World Imagery + noms des lieux.
import type { StyleSpecification } from "maplibre-gl";

export type FondCarte = "plan" | "satellite";

export const STYLE_PLAN = "https://tiles.openfreemap.org/styles/liberty";

export const STYLE_SATELLITE: StyleSpecification = {
  version: 8,
  sources: {
    satellite: {
      type: "raster",
      tiles: ["https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"],
      tileSize: 256,
      maxzoom: 19,
      attribution: "Images © Esri, Maxar, Earthstar Geographics",
    },
    noms: {
      type: "raster",
      tiles: ["https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}"],
      tileSize: 256,
      maxzoom: 19,
    },
  },
  layers: [
    { id: "satellite", type: "raster", source: "satellite" },
    { id: "noms", type: "raster", source: "noms" },
  ],
};

export function styleCarte(fond: FondCarte) {
  return fond === "satellite" ? STYLE_SATELLITE : STYLE_PLAN;
}

// Kinshasa : centre par defaut quand aucun point n'est encore place.
export const CENTRE_PAR_DEFAUT: [number, number] = [15.3136, -4.3317];

export function positionValide(lat: unknown, lng: unknown): lat is number {
  return typeof lat === "number" && typeof lng === "number" && isFinite(lat) && isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
}

// Itineraire depuis la position du visiteur (Google Maps sur ordinateur, appli GPS sur telephone).
export function lienItineraire(lat: number, lng: number): string {
  return "https://www.google.com/maps/dir/?api=1&destination=" + lat + "," + lng;
}

export function lienGoogleMaps(lat: number, lng: number): string {
  return "https://www.google.com/maps/search/?api=1&query=" + lat + "," + lng;
}

// Lit des coordonnees collees par l'admin : « -4.3317, 15.3136 », « -4.3317 15.3136 »,
// ou un lien Google Maps (…/@-4.3317,15.3136,17z… ou …?q=-4.3317,15.3136).
export function lireCoordonnees(texte: string): { lat: number; lng: number } | null {
  const t = texte.trim();
  const motifs = [/@(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/, /[?&](?:q|query|destination|ll)=(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/, /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/, /^(-?\d+(?:[.,]\d+)?)\s*[,;\s]\s*(-?\d+(?:[.,]\d+)?)$/];
  for (const motif of motifs) {
    const m = t.match(motif);
    if (m) {
      const lat = parseFloat(m[1].replace(",", "."));
      const lng = parseFloat(m[2].replace(",", "."));
      if (positionValide(lat, lng)) return { lat, lng };
    }
  }
  return null;
}
