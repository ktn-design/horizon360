// Reperes d'une visite 360 : apparence et marqueurs Photo Sphere Viewer, partages par la
// visite (components/VisiteVirtuelle.tsx) et l'editeur de l'administration.
import type { MarkerConfig } from "@photo-sphere-viewer/markers-plugin";
import { Hotspot360, Panorama360, PositionVue, TypeRepere360 } from "@/types";
import type { CleTraduction } from "./translations";
import { distanceSol, formaterMetres } from "./metre";
import { videosDepuisLiens, vignette } from "./videosEnLigne";

// Icones au trait (style Lucide, licence ISC), dessinees en blanc sur les reperes.
export const ICONES: Record<string, string> = {
  lit: '<path d="M2 20v-8a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v8"/><path d="M4 10V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v4"/><path d="M12 4v6"/><path d="M2 18h20"/>',
  canape: '<path d="M20 9V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v3"/><path d="M2 16a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-5a2 2 0 0 0-4 0v1.5a.5.5 0 0 1-.5.5h-11a.5.5 0 0 1-.5-.5V11a2 2 0 0 0-4 0z"/><path d="M4 18v2"/><path d="M20 18v2"/><path d="M12 4v9"/>',
  marmite: '<path d="M2 12h20"/><path d="M20 12v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8"/><path d="m4 8 16-4"/><path d="m8.86 6.78-.45-1.81a2 2 0 0 1 1.45-2.43l1.94-.48a2 2 0 0 1 2.43 1.46l.45 1.8"/>',
  bain: '<path d="M9 6 6.5 3.5a1.5 1.5 0 0 0-1-.5C4.683 3 4 3.683 4 4.5V17a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5"/><line x1="10" x2="8" y1="5" y2="7"/><line x1="2" x2="22" y1="12" y2="12"/><line x1="7" x2="7" y1="19" y2="21"/><line x1="17" x2="17" y1="19" y2="21"/>',
  couverts: '<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/>',
  bureau: '<path d="M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/><rect width="20" height="14" x="2" y="6" rx="2"/>',
  vagues: '<path d="M2 6c.6.5 1.2 1 2.5 1C7 7 7 5 9.5 5c2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/><path d="M2 12c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/><path d="M2 18c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/>',
  arbre: '<path d="M10 10v.2A3 3 0 0 1 8.9 16H5a3 3 0 0 1-1-5.8V10a3 3 0 0 1 6 0Z"/><path d="M7 16v6"/><path d="M13 19v3"/><path d="M12 19h8.3a1 1 0 0 0 .7-1.7L18 14h.3a1 1 0 0 0 .7-1.7L16 9h.2a1 1 0 0 0 .8-1.7L13 3l-1.4 1.5"/>',
  soleil: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>',
  porte: '<path d="M13 4h3a2 2 0 0 1 2 2v14"/><path d="M2 20h3"/><path d="M13 20h9"/><path d="M10 12v.01"/><path d="M13 4.562v16.157a1 1 0 0 1-1.242.97L5 20V5.562a2 2 0 0 1 1.515-1.94l4-1A2 2 0 0 1 13 4.561Z"/>',
  voiture: '<path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/>',
  etincelles: '<path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/>',
  fleche: '<path d="M7 17 17 7"/><path d="M7 7h10v10"/>',
  gyroscope: '<rect width="14" height="20" x="5" y="2" rx="2" ry="2"/><path d="M12 18h.01"/>',
  immeuble: '<rect width="16" height="20" x="4" y="2" rx="2"/><path d="M9 22v-4h6v4"/><path d="M8 6h.01M16 6h.01M12 6h.01M12 10h.01M12 14h.01M16 10h.01M16 14h.01M8 10h.01M8 14h.01"/>',
  casque: '<path d="M2 9a3 3 0 0 1 3-3h14a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3h-3.5l-2-2.5a.7.7 0 0 0-1 0l-2 2.5H5a3 3 0 0 1-3-3z"/><circle cx="8" cy="12" r="1.6"/><circle cx="16" cy="12" r="1.6"/>',
  avancer: '<path d="m5 12 7-7 7 7"/><path d="M12 19V5"/>',
  lien: '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
  son: '<path d="M11 4.7a.7.7 0 0 0-1.2-.5L6.4 7.6A1.4 1.4 0 0 1 5.4 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.4a1.4 1.4 0 0 1 1 .4l3.4 3.4a.7.7 0 0 0 1.2-.5z"/><path d="M16 9a5 5 0 0 1 0 6"/><path d="M19.4 18.4a9 9 0 0 0 0-12.7"/>',
  regle: '<path d="M21.3 15.3a2.4 2.4 0 0 1 0 3.4l-2.6 2.6a2.4 2.4 0 0 1-3.4 0L2.7 8.7a2.41 2.41 0 0 1 0-3.4l2.6-2.6a2.41 2.41 0 0 1 3.4 0Z"/><path d="m14.5 12.5 2-2"/><path d="m11.5 9.5 2-2"/><path d="m8.5 6.5 2-2"/><path d="m17.5 15.5 2-2"/>',
  groupe: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  partager: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" x2="15.42" y1="13.51" y2="17.49"/><line x1="15.41" x2="8.59" y1="6.51" y2="10.49"/>',
  video: '<path d="m16 13 5.2 3.5a.5.5 0 0 0 .8-.4V7.9a.5.5 0 0 0-.8-.4L16 11"/><rect x="2" y="6" width="14" height="12" rx="2"/>',
};

// L'ordre compte : "salle de bain" et "salle a manger" doivent passer avant "salle".
const REGLES_ICONES: [RegExp, string][] = [
  [/salle de bain|salle d'eau|sdb|bain|douche|toilette|\bwc\b|bathroom|shower/, "bain"],
  [/salle a manger|dining|repas/, "couverts"],
  [/chambre|suite|dortoir|bedroom|\bbed/, "lit"],
  [/cuisine|kitchen|kitchenette/, "marmite"],
  [/salon|sejour|living|lounge|detente/, "canape"],
  [/bureau|office|etude|travail/, "bureau"],
  [/piscine|pool|spa|jacuzzi/, "vagues"],
  [/jardin|garden|cour|parc/, "arbre"],
  [/balcon|terrasse|toit|rooftop|exterieur|veranda|patio/, "soleil"],
  [/garage|parking/, "voiture"],
  [/entree|hall|couloir|corridor|vestibule|escalier|porte|accueil|reception/, "porte"],
  [/salle|scene|evenement|fete|ceremonie|ballroom|conference/, "etincelles"],
  [/restaurant|bar|cafe/, "couverts"],
];

export function normaliser(texte: string): string {
  return texte.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
}

export function iconePourPiece(...textes: string[]): string {
  const texte = normaliser(textes.join(" "));
  const regle = REGLES_ICONES.find(([motif]) => motif.test(texte));
  return regle ? regle[1] : "fleche";
}

export function svg(nomIcone: string): string {
  return (
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    ICONES[nomIcone] +
    "</svg>"
  );
}

export function echapper(texte: string): string {
  return texte.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

export type Traduire = (cle: CleTraduction) => string;

export function typeRepere(h: Hotspot360): TypeRepere360 {
  return h.type || "piece";
}

// Reperes « de navigation » : ils menent a une autre photo 360.
export function menePiece(h: Hotspot360): boolean {
  const type = typeRepere(h);
  return (type === "piece" || type === "deplacement") && !!h.panoramaCible;
}

// Lien interne (autre bien du site) ou externe (autre site, video YouTube...).
export function ouvrirLien(url: string) {
  if (!url || !/^(https?:\/\/|\/(?!\/))/i.test(url)) return;
  if (url.startsWith("/")) window.location.href = url;
  else window.open(url, "_blank", "noopener,noreferrer");
}

// Point au milieu de deux positions (sur la sphere), pour la cote d'une mesure.
export function milieu(a: PositionVue, b: PositionVue): PositionVue {
  const va = [Math.sin(a.yaw) * Math.cos(a.pitch), Math.sin(a.pitch), -Math.cos(a.yaw) * Math.cos(a.pitch)];
  const vb = [Math.sin(b.yaw) * Math.cos(b.pitch), Math.sin(b.pitch), -Math.cos(b.yaw) * Math.cos(b.pitch)];
  const m = va.map((x, i) => x + vb[i]);
  const n = Math.hypot(m[0], m[1], m[2]) || 1;
  return { yaw: Math.atan2(m[0] / n, -m[2] / n), pitch: Math.asin(m[1] / n) };
}

// Videos et hologrammes : le visiteur peut les fermer ou tous les masquer.
export function estMedia(h: Hotspot360): boolean {
  const type = typeRepere(h);
  return type === "hologramme" || type === "video" || type === "youtube";
}

// Centre de plusieurs positions (sur la sphere).
export function centre(points: PositionVue[]): PositionVue {
  const v = [0, 0, 0];
  for (const p of points) {
    v[0] += Math.sin(p.yaw) * Math.cos(p.pitch);
    v[1] += Math.sin(p.pitch);
    v[2] += -Math.cos(p.yaw) * Math.cos(p.pitch);
  }
  const n = Math.hypot(v[0], v[1], v[2]) || 1;
  return { yaw: Math.atan2(v[0] / n, -v[2] / n), pitch: Math.asin(v[1] / n) };
}

// Les 4 coins d'un ecran dans l'ordre attendu par la visite (haut gauche, haut droit,
// bas droit, bas gauche), quel que soit l'ordre des clics de l'administrateur. Dans le
// mauvais ordre, l'ecran est vu « de dos » et reste invisible.
export function ordonnerCoins(coins: PositionVue[]): PositionVue[] {
  if (coins.length !== 4) return coins;
  const c = centre(coins);
  // Ecart de yaw ramene entre -PI et PI autour du centre (ecran a cheval sur le 0/360).
  const ecart = (p: PositionVue) => Math.atan2(Math.sin(p.yaw - c.yaw), Math.cos(p.yaw - c.yaw));
  const parHauteur = [...coins].sort((a, b) => b.pitch - a.pitch);
  const [hautG, hautD] = parHauteur.slice(0, 2).sort((a, b) => ecart(a) - ecart(b));
  const [basG, basD] = parHauteur.slice(2).sort((a, b) => ecart(a) - ecart(b));
  return [hautG, hautD, basD, basG];
}

// Mention obligatoire d'une publicite : « Publicite · Annonceur ».
function puce(h: Hotspot360, t: Traduire): string {
  return "<span class='h360-pub'>" + echapper(t("visite_publicite")) + (h.annonceur ? " · " + echapper(h.annonceur) : "") + "</span>";
}

function boutonFermer(h: Hotspot360, t: Traduire): string {
  return "<button type='button' class='h360-fermer' data-fermer='" + echapper(h.id) + "' aria-label='" + echapper(t("visite_fermer")) + "'>×</button>";
}

// Identifiant du repere a partir de celui du marqueur (une mesure a 2 marqueurs : trait + cote).
export function idRepere(idMarqueur: string): string {
  return idMarqueur.split("__")[0];
}

const ZOOM_TAILLE = { zoom: [0.6, 1.6] as [number, number] };

// Marqueurs Photo Sphere Viewer de tous les reperes d'une piece.
// edition : visibles et cliquables pour etre selectionnes (editeur de l'administration).
export function construireMarqueurs(
  hotspots: Hotspot360[],
  panoramas: Panorama360[],
  t: Traduire,
  options: { selection?: string | null; masques?: ReadonlySet<string>; masquerMedias?: boolean; edition?: boolean } = {}
): MarkerConfig[] {
  const marqueurs: MarkerConfig[] = [];
  for (const h of hotspots) {
    const type = typeRepere(h);
    if (estMedia(h) && (options.masquerMedias || options.masques?.has(h.id))) continue;
    // Bouton de fermeture : pour le visiteur seulement.
    const fermer = options.edition ? "" : boutonFermer(h, t);
    const position = { yaw: h.yaw, pitch: h.pitch };
    const choisi = options.selection === h.id ? " h360-choisi" : "";

    if (type === "piece") {
      const cible = panoramas.find((p) => p.url === h.panoramaCible);
      const nom = cible?.nom || h.label;
      marqueurs.push({
        id: h.id,
        position,
        anchor: "center center",
        html:
          "<div class='h360-repere" + choisi + "'>" +
          "<div class='h360-repere-icone'>" + svg(iconePourPiece(cible?.nom || "", h.label)) + "</div>" +
          "<div class='h360-repere-etiquette'><span class='h360-repere-vers'>" + echapper(t("visite_vers")) + "</span><span class='h360-repere-nom'>" + echapper(nom) + "</span></div>" +
          "</div>",
      });
    } else if (type === "deplacement") {
      marqueurs.push({
        id: h.id,
        position,
        anchor: "center center",
        html:
          "<div class='h360-pas" + choisi + "'>" +
          "<div class='h360-pas-disque'>" + svg("avancer") + "</div>" +
          "<span class='h360-pas-texte'>" + echapper(h.label || t("visite_avancer")) + "</span>" +
          "</div>",
      });
    } else if (type === "lien") {
      marqueurs.push({
        id: h.id,
        position,
        anchor: "center center",
        html:
          "<div class='h360-lien" + choisi + "'>" +
          "<span class='h360-lien-icone'>" + svg("lien") + "</span>" +
          "<span class='h360-lien-textes'><span class='h360-repere-vers'>" + echapper(t("visite_ouvrir")) + "</span><span class='h360-repere-nom'>" + echapper(h.label) + "</span></span>" +
          "</div>",
      });
    } else if (type === "objet") {
      marqueurs.push({
        id: h.id,
        position,
        anchor: "center center",
        html:
          "<div class='h360-objet" + choisi + "'>" +
          "<span class='h360-objet-point'>" + svg("info") + "</span>" +
          "<span class='h360-objet-nom'>" + echapper(h.label) + "</span>" +
          "</div>",
      });
    } else if (type === "hologramme") {
      const largeur = h.taille || 220;
      marqueurs.push({
        id: h.id,
        position,
        anchor: "center center",
        size: { width: largeur, height: largeur },
        scale: ZOOM_TAILLE,
        html:
          "<div class='h360-holo" + choisi + (h.lienUrl ? " h360-holo-lien" : "") + "' style='width:" + largeur + "px'>" +
          "<div class='h360-holo-flotte'>" +
          (h.imageUrl ? "<img src='" + echapper(h.imageUrl) + "' alt='" + echapper(h.label) + "' draggable='false'/>" : "") +
          (h.label ? "<span class='h360-holo-texte'>" + echapper(h.label) + "</span>" : "") +
          (h.annonceur ? puce(h, t) : "") +
          fermer +
          "</div><div class='h360-holo-socle'></div></div>",
      });
    } else if (type === "video" && h.videoUrl) {
      if (h.coins && h.coins.length === 4) {
        const coins = ordonnerCoins(h.coins);
        marqueurs.push({
          id: h.id,
          videoLayer: h.videoUrl,
          position: coins.map((c) => ({ yaw: c.yaw, pitch: c.pitch })) as MarkerConfig["position"],
          autoplay: true,
          tooltip: { content: echapper(t("visite_toucher_son")), trigger: "hover" },
        });
        if (fermer) {
          // Video plaquee : le bouton de fermeture est pose sur son coin haut droit.
          marqueurs.push({ id: h.id + "__fermer", position: coins[1], anchor: "center center", html: fermer });
        }
      } else {
        const largeur = h.taille || 320;
        const ecran =
          "<div class='h360-ecran" + choisi + "' style='width:" + largeur + "px'>" +
          "<video src='" + echapper(h.videoUrl) + "' autoplay muted loop playsinline preload='metadata'></video>" +
          "<span class='h360-ecran-son'>" + svg("son") + echapper(t("visite_toucher_son")) + "</span>" +
          (h.label ? "<span class='h360-ecran-titre'>" + echapper(h.label) + "</span>" : "") +
          (h.annonceur ? "<span class='h360-ecran-pub'>" + puce(h, t) + "</span>" : "") +
          fermer +
          "</div>";
        marqueurs.push({
          id: h.id,
          position,
          anchor: "center center",
          size: { width: largeur, height: Math.round(largeur * 0.5625) },
          scale: ZOOM_TAILLE,
          html:
            h.styleVideo === "hologramme"
              ? "<div class='h360-holo h360-holo-video'><div class='h360-holo-flotte'>" + ecran + "</div><div class='h360-holo-socle'></div></div>"
              : ecran,
        });
      }
    } else if (type === "youtube" && h.coins && h.coins.length === 4) {
      const videos = videosDepuisLiens(h.liensVideo);
      if (videos.length === 0) continue;
      // Image d'apercu plaquee dans le rectangle (perspective du mur), bouton lecture au centre.
      marqueurs.push({
        id: h.id,
        imageLayer: vignette(videos[0]),
        position: ordonnerCoins(h.coins).map((c) => ({ yaw: c.yaw, pitch: c.pitch })) as MarkerConfig["position"],
        opacity: 0.97,
      });
      marqueurs.push({
        id: h.id + "__lire",
        position: centre(h.coins),
        anchor: "center center",
        html:
          "<div class='h360-lire" + choisi + "'>" +
          "<span class='h360-lire-bouton'><svg viewBox='0 0 24 24' aria-hidden='true'><path d='M8 5v14l11-7z' fill='currentColor'/></svg></span>" +
          (h.label || videos.length > 1
            ? "<span class='h360-lire-texte'>" + echapper(h.label || "") + (videos.length > 1 ? (h.label ? " · " : "") + videos.length + " " + echapper(t("visite_videos")) : "") + "</span>"
            : "") +
          (h.annonceur ? puce(h, t) : "") +
          fermer +
          "</div>",
      });
    } else if (type === "mesure" && h.fin) {
      marqueurs.push(...traitLaser(h.id, position, h.fin, options.selection === h.id));
      marqueurs.push(pointLaser(h.id + "__a", position), pointLaser(h.id + "__b", h.fin));
      marqueurs.push({
        id: h.id + "__cote",
        position: milieu(position, h.fin),
        anchor: "center center",
        html: "<span class='h360-cote" + choisi + "'>" + svg("regle") + echapper(h.label) + "</span>",
      });
    }
  }
  return marqueurs;
}

// Trait de mesure « laser » futuriste : halo bleu, coeur clair et energie qui circule.
function traitLaser(id: string, a: PositionVue, b: PositionVue, choisi = false): MarkerConfig[] {
  const ligne: [number, number][] = [
    [a.yaw, a.pitch],
    [b.yaw, b.pitch],
  ];
  return [
    { id: id + "__halo", polyline: ligne, svgStyle: { stroke: choisi ? "#93c5fd" : "#0ea5e9", strokeWidth: "14px", strokeOpacity: "0.28", strokeLinecap: "round", filter: "blur(3px)" } },
    { id, polyline: ligne, svgStyle: { stroke: "#e0f2fe", strokeWidth: "2.5px", strokeLinecap: "round", filter: "drop-shadow(0 0 4px #38bdf8)" } },
    {
      id: id + "__flux",
      polyline: ligne,
      className: "h360-laser-flux",
      svgStyle: { stroke: "#38bdf8", strokeWidth: "5px", strokeDasharray: "2 16", strokeLinecap: "round", filter: "drop-shadow(0 0 6px #38bdf8)" },
    },
  ];
}

function pointLaser(id: string, position: PositionVue): MarkerConfig {
  return { id, position, anchor: "center center", html: "<span class='h360-laser-point'></span>" };
}

// Metre du visiteur : points poses au sol, segments et distances estimees.
export function marqueursMetre(points: PositionVue[], hauteur: number, langue: string): MarkerConfig[] {
  const marqueurs: MarkerConfig[] = [];
  points.forEach((p, i) => {
    if (i > 0) marqueurs.push(...traitLaser("metre-trait-" + i, points[i - 1], p));
    marqueurs.push(pointLaser("metre-point-" + i, p));
    if (i === 0) return;
    const a = points[i - 1];
    marqueurs.push({
      id: "metre-cote-" + i,
      position: milieu(a, p),
      anchor: "center center",
      html: "<span class='h360-cote'>" + echapper(formaterMetres(distanceSol(a, p, hauteur), langue, true)) + "</span>",
    });
  });
  return marqueurs;
}

// Apparence des reperes (visite et editeur).
export const STYLES_REPERES = `
.h360-repere {
  display: flex; flex-direction: column; align-items: center; gap: 8px; cursor: pointer;
  font-family: var(--font-geist-sans), system-ui, sans-serif; color: #fff;
  -webkit-tap-highlight-color: transparent; transition: transform .25s ease;
}
.h360-repere:hover { transform: translateY(-3px); }
.h360-repere-icone {
  position: relative; display: grid; place-items: center; width: 48px; height: 48px; border-radius: 999px;
  background: rgba(15, 23, 42, .42); border: 1px solid rgba(255, 255, 255, .55);
  backdrop-filter: blur(14px) saturate(160%); -webkit-backdrop-filter: blur(14px) saturate(160%);
  box-shadow: 0 8px 24px rgba(0, 0, 0, .35), inset 0 1px 0 rgba(255, 255, 255, .25);
  transition: background .25s ease, border-color .25s ease;
}
.h360-repere-icone::after {
  content: ""; position: absolute; inset: -1px; border-radius: inherit; border: 1px solid rgba(255, 255, 255, .7);
  animation: h360-pulsation 2.4s ease-out infinite; pointer-events: none;
}
.h360-repere:hover .h360-repere-icone { background: rgba(255, 255, 255, .92); border-color: #fff; color: #0f172a; }
.h360-repere-icone svg { width: 22px; height: 22px; }
.h360-repere-etiquette {
  display: flex; flex-direction: column; align-items: center; padding: 6px 14px 7px; border-radius: 12px;
  background: rgba(15, 23, 42, .5); border: 1px solid rgba(255, 255, 255, .18);
  backdrop-filter: blur(14px) saturate(160%); -webkit-backdrop-filter: blur(14px) saturate(160%);
  box-shadow: 0 6px 18px rgba(0, 0, 0, .3); line-height: 1.15; white-space: nowrap;
}
.h360-repere-vers { font-size: 9px; font-weight: 500; letter-spacing: .18em; text-transform: uppercase; color: rgba(255, 255, 255, .7); }
.h360-repere-nom { font-size: 14px; font-weight: 600; letter-spacing: .01em; color: #fff; }
@keyframes h360-pulsation { 0% { transform: scale(1); opacity: .8; } 80%, 100% { transform: scale(1.6); opacity: 0; } }

/* Deplacement : disque couche au sol, fleche vers l'avant. */
.h360-pas { display: flex; flex-direction: column; align-items: center; gap: 4px; cursor: pointer; color: #fff; font-family: var(--font-geist-sans), system-ui, sans-serif; }
.h360-pas-disque {
  display: grid; place-items: center; width: 78px; height: 78px; border-radius: 999px;
  background: radial-gradient(circle, rgba(255,255,255,.35) 0%, rgba(255,255,255,.12) 55%, rgba(255,255,255,0) 72%);
  border: 2px solid rgba(255, 255, 255, .85);
  transform: perspective(260px) rotateX(58deg);
  box-shadow: 0 0 22px rgba(255, 255, 255, .45);
  animation: h360-sol 2s ease-in-out infinite;
}
.h360-pas-disque svg { width: 38px; height: 38px; filter: drop-shadow(0 2px 3px rgba(0,0,0,.6)); }
.h360-pas:hover .h360-pas-disque { background: rgba(255, 255, 255, .85); color: #0f172a; }
.h360-pas-texte { padding: 3px 10px; border-radius: 999px; background: rgba(15, 23, 42, .6); font-size: 12px; font-weight: 600; white-space: nowrap; color: #fff; }
@keyframes h360-sol { 0%, 100% { box-shadow: 0 0 14px rgba(255,255,255,.35); } 50% { box-shadow: 0 0 30px rgba(255,255,255,.75); } }

/* Lien */
.h360-lien {
  display: flex; align-items: center; gap: 10px; padding: 7px 16px 7px 8px; border-radius: 999px; cursor: pointer;
  background: rgba(15, 23, 42, .55); border: 1px solid rgba(255, 255, 255, .3); color: #fff;
  backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px); box-shadow: 0 6px 18px rgba(0, 0, 0, .3);
  font-family: var(--font-geist-sans), system-ui, sans-serif; white-space: nowrap; transition: transform .2s ease;
}
.h360-lien:hover { transform: translateY(-2px); }
.h360-lien-icone { display: grid; place-items: center; width: 34px; height: 34px; border-radius: 999px; background: #fff; color: #0f172a; }
.h360-lien-icone svg { width: 18px; height: 18px; }
.h360-lien-textes { display: flex; flex-direction: column; line-height: 1.15; }

/* Objet : point « i » et nom */
.h360-objet { display: flex; align-items: center; gap: 8px; cursor: pointer; color: #fff; font-family: var(--font-geist-sans), system-ui, sans-serif; }
.h360-objet-point {
  position: relative; display: grid; place-items: center; width: 30px; height: 30px; border-radius: 999px;
  background: #fff; color: #0f172a; box-shadow: 0 0 0 6px rgba(255, 255, 255, .25), 0 4px 14px rgba(0, 0, 0, .4);
}
.h360-objet-point svg { width: 18px; height: 18px; }
.h360-objet-point::after {
  content: ""; position: absolute; inset: -6px; border-radius: 999px; border: 2px solid rgba(255,255,255,.8);
  animation: h360-pulsation 2.4s ease-out infinite;
}
.h360-objet-nom {
  padding: 4px 10px; border-radius: 8px; background: rgba(15, 23, 42, .6); font-size: 13px; font-weight: 600; white-space: nowrap;
  color: #fff; opacity: .9; transition: opacity .2s ease;
}

/* Hologramme : image semi-transparente qui flotte, halo lumineux et socle */
.h360-holo { position: relative; display: flex; flex-direction: column; align-items: center; pointer-events: auto; }
.h360-holo-lien { cursor: pointer; }
.h360-holo-flotte {
  position: relative; display: flex; flex-direction: column; align-items: center; gap: 6px; width: 100%;
  animation: h360-flotter 4s ease-in-out infinite;
}
.h360-holo-flotte img {
  width: 100%; height: auto; border-radius: 10px; opacity: .82; mix-blend-mode: screen;
  filter: drop-shadow(0 0 10px rgba(147, 197, 253, .9)) drop-shadow(0 0 26px rgba(147, 197, 253, .55)) saturate(1.1) brightness(1.08);
  -webkit-mask-image: repeating-linear-gradient(to bottom, #000 0 3px, rgba(0,0,0,.82) 3px 4px);
  mask-image: repeating-linear-gradient(to bottom, #000 0 3px, rgba(0,0,0,.82) 3px 4px);
  animation: h360-scintiller 3.2s ease-in-out infinite;
}
.h360-holo-texte {
  padding: 4px 12px; border-radius: 999px; background: rgba(15, 23, 42, .55); border: 1px solid rgba(147, 197, 253, .6);
  color: #fff; font: 600 14px var(--font-geist-sans), system-ui, sans-serif; text-shadow: 0 0 8px rgba(147, 197, 253, .9); white-space: nowrap;
}
.h360-holo-socle {
  width: 60%; height: 14px; margin-top: 10px; border-radius: 50%;
  background: radial-gradient(ellipse, rgba(147, 197, 253, .75) 0%, rgba(147, 197, 253, .15) 60%, transparent 75%);
  animation: h360-socle 4s ease-in-out infinite;
}
@keyframes h360-flotter { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-12px); } }
@keyframes h360-socle { 0%, 100% { opacity: 1; transform: scaleX(1); } 50% { opacity: .55; transform: scaleX(.8); } }
@keyframes h360-scintiller { 0%, 100% { opacity: .82; } 46% { opacity: .82; } 48% { opacity: .55; } 50% { opacity: .85; } }

/* Video flottante */
.h360-ecran {
  position: relative; border-radius: 12px; overflow: hidden; cursor: pointer; background: #000;
  border: 1px solid rgba(255, 255, 255, .4); box-shadow: 0 0 0 4px rgba(255,255,255,.08), 0 14px 40px rgba(0, 0, 0, .55);
}
.h360-ecran video { display: block; width: 100%; aspect-ratio: 16 / 9; object-fit: cover; }
.h360-ecran-son {
  position: absolute; right: 8px; bottom: 8px; display: flex; align-items: center; gap: 6px; padding: 4px 10px; border-radius: 999px;
  background: rgba(15, 23, 42, .7); color: #fff; font: 600 11px var(--font-geist-sans), system-ui, sans-serif;
}
.h360-ecran-son svg { width: 14px; height: 14px; }
.h360-ecran-sonore .h360-ecran-son { display: none; }
.h360-ecran-titre {
  position: absolute; left: 8px; top: 8px; padding: 3px 10px; border-radius: 999px; background: rgba(15, 23, 42, .7);
  color: #fff; font: 600 12px var(--font-geist-sans), system-ui, sans-serif;
}

/* Video hologramme : semi-transparente, halo, flotte */
.h360-holo-video .h360-ecran {
  background: transparent; border-color: rgba(147, 197, 253, .7); overflow: visible;
  box-shadow: 0 0 18px rgba(147, 197, 253, .7), 0 0 40px rgba(147, 197, 253, .35);
}
.h360-holo-video video {
  border-radius: 12px; opacity: .8; mix-blend-mode: screen;
  -webkit-mask-image: repeating-linear-gradient(to bottom, #000 0 3px, rgba(0,0,0,.8) 3px 4px);
  mask-image: repeating-linear-gradient(to bottom, #000 0 3px, rgba(0,0,0,.8) 3px 4px);
}

/* Rectangle YouTube : bouton lecture */
.h360-lire { position: relative; display: flex; flex-direction: column; align-items: center; gap: 6px; cursor: pointer; }
.h360-lire-bouton {
  display: grid; place-items: center; width: 58px; height: 58px; border-radius: 999px; background: rgba(255, 255, 255, .92); color: #0f172a;
  box-shadow: 0 0 0 6px rgba(255, 255, 255, .25), 0 8px 24px rgba(0, 0, 0, .5); transition: transform .2s ease;
}
.h360-lire-bouton svg { width: 28px; height: 28px; margin-left: 3px; }
.h360-lire:hover .h360-lire-bouton { transform: scale(1.1); }
.h360-lire-texte {
  padding: 3px 10px; border-radius: 999px; background: rgba(15, 23, 42, .75); color: #fff;
  font: 600 12px var(--font-geist-sans), system-ui, sans-serif; white-space: nowrap;
}

/* Mention publicite */
.h360-pub {
  display: inline-block; padding: 2px 8px; border-radius: 6px; background: rgba(15, 23, 42, .8); color: #fff;
  font: 600 10px var(--font-geist-sans), system-ui, sans-serif; letter-spacing: .04em; white-space: nowrap;
}
.h360-ecran-pub { position: absolute; left: 8px; bottom: 8px; }

/* Fermer une video ou un hologramme */
.h360-fermer {
  position: absolute; top: -12px; right: -12px; z-index: 2; display: grid; place-items: center;
  width: 28px; height: 28px; border-radius: 999px; cursor: pointer;
  background: rgba(15, 23, 42, .85); border: 1px solid rgba(255, 255, 255, .6); color: #fff;
  font: 700 18px/1 system-ui, sans-serif; box-shadow: 0 2px 8px rgba(0, 0, 0, .5);
}
.h360-fermer:hover { background: #fff; color: #0f172a; }
.h360-ecran > .h360-fermer { top: 6px; right: 6px; }
.psv-marker > .h360-fermer { position: static; }

/* Mesures (repere « Mesure » et metre du visiteur) : style laser / hologramme bleu */
.h360-laser-flux { animation: h360-flux 0.9s linear infinite; }
@keyframes h360-flux { to { stroke-dashoffset: -36; } }
.h360-laser-point {
  position: relative; display: block; width: 16px; height: 16px; border-radius: 999px;
  background: radial-gradient(circle, #f0f9ff 0 30%, #38bdf8 32% 55%, rgba(14, 165, 233, .15) 58%);
  border: 1.5px solid #7dd3fc; box-shadow: 0 0 10px #38bdf8, 0 0 22px rgba(56, 189, 248, .6);
}
.h360-laser-point::after {
  content: ""; position: absolute; inset: -9px; border-radius: 999px; border: 1.5px solid rgba(125, 211, 252, .8);
  animation: h360-onde 1.8s ease-out infinite;
}
@keyframes h360-onde { from { transform: scale(.5); opacity: 1; } to { transform: scale(1.5); opacity: 0; } }
.h360-cote {
  position: relative; display: flex; align-items: center; gap: 7px; padding: 5px 14px; border-radius: 8px; white-space: nowrap;
  background: linear-gradient(180deg, rgba(8, 47, 73, .88), rgba(2, 6, 23, .9));
  border: 1px solid rgba(56, 189, 248, .85); color: #e0f2fe;
  font: 700 14px var(--font-geist-mono), ui-monospace, monospace; letter-spacing: .06em; font-variant-numeric: tabular-nums;
  text-shadow: 0 0 8px rgba(56, 189, 248, .9);
  box-shadow: 0 0 14px rgba(56, 189, 248, .55), inset 0 0 12px rgba(56, 189, 248, .25);
  backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px);
}
.h360-cote::before, .h360-cote::after {
  content: ""; position: absolute; width: 8px; height: 8px; border-color: #7dd3fc; border-style: solid;
}
.h360-cote::before { top: -4px; left: -4px; border-width: 2px 0 0 2px; }
.h360-cote::after { bottom: -4px; right: -4px; border-width: 0 2px 2px 0; }
.h360-cote svg { width: 16px; height: 16px; color: #7dd3fc; filter: drop-shadow(0 0 4px #38bdf8); }

/* Editeur : repere selectionne */
.h360-choisi { outline: 3px solid #60a5fa; outline-offset: 4px; border-radius: 14px; }

@media (prefers-reduced-motion: reduce) {
  .h360-laser-flux, .h360-laser-point::after,
  .h360-repere-icone::after, .h360-objet-point::after, .h360-pas-disque, .h360-holo-flotte, .h360-holo-flotte img, .h360-holo-socle { animation: none; }
  .h360-repere { transition: none; }
}
`;
