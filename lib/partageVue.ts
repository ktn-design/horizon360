// Partage d'une vue precise d'une visite 360 : ?piece=<id>&vue=<yaw>,<pitch> (en degres).
import { Panorama360 } from "@/types";

function parametres(): URLSearchParams {
  return new URLSearchParams(typeof window === "undefined" ? "" : window.location.search);
}

// Photo de depart : celle du lien partage, sinon la premiere.
export function pieceDepuisAdresse(panoramas: Panorama360[]): string {
  const id = parametres().get("piece");
  return (panoramas.find((p) => p.id === id) || panoramas[0]).url;
}

// Direction du regard du lien partage (radians), ou null.
export function vueDepuisAdresse(): { yaw: number; pitch: number } | null {
  const [yaw, pitch] = (parametres().get("vue") || "").split(",").map(Number);
  if (!Number.isFinite(yaw) || !Number.isFinite(pitch)) return null;
  return { yaw: (yaw * Math.PI) / 180, pitch: Math.max(-90, Math.min(90, pitch)) * (Math.PI / 180) };
}

export function adresseVue(pieceId: string | undefined, yaw: number, pitch: number): string {
  const adresse = new URL(window.location.origin + window.location.pathname);
  if (pieceId) adresse.searchParams.set("piece", pieceId);
  adresse.searchParams.set("vue", Math.round((yaw * 180) / Math.PI) + "," + Math.round((pitch * 180) / Math.PI));
  return adresse.toString();
}
