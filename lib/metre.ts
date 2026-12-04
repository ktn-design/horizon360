// Metre du visiteur.
// - Photo 360 : un point du sol vu sous l'angle « pitch » (negatif) est a la distance horizontale
//   h / tan(-pitch) de l'appareil photo, h etant la hauteur de l'appareil. On en deduit la
//   distance entre deux points du sol (estimation : quelques % d'erreur).
// - Maquette 3D : les coordonnees du fichier sont en metres, la distance est exacte.
import { PositionVue } from "@/types";

export const HAUTEUR_CAMERA_DEFAUT = 1.6;
// Sous cet angle (≈ 3°), le point est trop proche de l'horizon pour etre mesure.
const PITCH_MAX_SOL = -0.05;

export function pointSol(p: PositionVue, hauteur: number): { x: number; z: number } | null {
  if (p.pitch > PITCH_MAX_SOL) return null;
  const r = hauteur / Math.tan(-p.pitch);
  return { x: r * Math.sin(p.yaw), z: -r * Math.cos(p.yaw) };
}

export function distanceSol(a: PositionVue, b: PositionVue, hauteur: number): number {
  const pa = pointSol(a, hauteur);
  const pb = pointSol(b, hauteur);
  if (!pa || !pb) return 0;
  return Math.hypot(pa.x - pb.x, pa.z - pb.z);
}

export function estAuSol(p: PositionVue): boolean {
  return p.pitch <= PITCH_MAX_SOL;
}

// Position de model-viewer (« 1.2m 0.5m -3m ») en nombres.
export function lirePosition3D(texte: string): [number, number, number] {
  const [x, y, z] = texte.split(/\s+/).map((v) => parseFloat(v));
  return [x || 0, y || 0, z || 0];
}

export function distance3D(a: string, b: string): number {
  const pa = lirePosition3D(a);
  const pb = lirePosition3D(b);
  return Math.hypot(pa[0] - pb[0], pa[1] - pb[1], pa[2] - pb[2]);
}

export function milieu3D(a: string, b: string): string {
  const pa = lirePosition3D(a);
  const pb = lirePosition3D(b);
  return pa.map((v, i) => (v + pb[i]) / 2 + "m").join(" ");
}

export function formaterMetres(m: number, langue: string, approx: boolean): string {
  const texte = m.toLocaleString(langue === "en" ? "en-GB" : "fr-FR", { maximumFractionDigits: m < 10 ? 2 : 1, minimumFractionDigits: m < 10 ? 2 : 1 });
  return (approx ? "≈ " : "") + texte + " m";
}
