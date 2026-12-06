"use client";

import { useEffect, useRef, useState } from "react";
import { Viewer } from "@photo-sphere-viewer/core";
import { MarkersPlugin } from "@photo-sphere-viewer/markers-plugin";
import type { MarkerConfig } from "@photo-sphere-viewer/markers-plugin";
import "@photo-sphere-viewer/core/index.css";
import "@photo-sphere-viewer/markers-plugin/index.css";
import { uploaderPhoto, uploaderVideo } from "@/lib/imageUtils";
import { Panorama360, Hotspot360, PositionVue, TypeRepere360, VariantePanorama } from "@/types";
import { texteErreur } from "@/lib/erreurs";
import { sourceAffichage } from "@/lib/panoramaStereo";
import { useLanguage } from "@/lib/LanguageContext";
import { STYLES_REPERES, construireMarqueurs, idRepere, typeRepere } from "@/lib/marqueurs360";
import { lireLienVideo } from "@/lib/videosEnLigne";

interface EditeurVisite360Props {
  panoramas: Panorama360[];
  onChange: (panoramas: Panorama360[]) => void;
}

// Outils de l'editeur : chacun cree un type de repere en cliquant 1, 2 ou 4 points dans la vue.
type Outil = "piece" | "deplacement" | "lien" | "objet" | "hologramme" | "video" | "video_mur" | "youtube" | "mesure";

const OUTILS: { id: Outil; nom: string; icone: string; points: number; consigne: string }[] = [
  { id: "piece", nom: "Vers une pièce", icone: "🚪", points: 1, consigne: "Cliquez sur la porte ou le passage qui mène à l'autre pièce." },
  { id: "deplacement", nom: "Avancer (A → B)", icone: "⬆️", points: 1, consigne: "Cliquez au sol, à l'endroit où le visiteur doit avancer." },
  { id: "objet", nom: "Fiche objet", icone: "ℹ️", points: 1, consigne: "Cliquez sur l'objet (table, télévision, lit...)." },
  { id: "lien", nom: "Lien", icone: "🔗", points: 1, consigne: "Cliquez à l'endroit où afficher le lien." },
  { id: "hologramme", nom: "Hologramme / pub", icone: "✨", points: 1, consigne: "Cliquez à l'endroit où l'hologramme doit flotter." },
  { id: "video", nom: "Vidéo flottante", icone: "🎬", points: 1, consigne: "Cliquez à l'endroit où l'écran doit flotter." },
  { id: "video_mur", nom: "Vidéo sur un mur", icone: "🖼️", points: 4, consigne: "Cliquez les 4 coins de l'écran sur le mur : haut gauche, haut droit, bas droit, bas gauche." },
  {
    id: "youtube",
    nom: "Vidéo YouTube (rectangle)",
    icone: "▶️",
    points: 4,
    consigne: "Cliquez les 4 coins du rectangle (écran de télévision, mur...) : haut gauche, haut droit, bas droit, bas gauche.",
  },
  { id: "mesure", nom: "Mesure", icone: "📏", points: 2, consigne: "Cliquez le début puis la fin de la cote (ex. d'un mur à l'autre, ou du sol au plafond)." },
];

const NOMS_TYPES: Record<TypeRepere360, string> = {
  piece: "Vers une pièce",
  deplacement: "Avancer (A → B)",
  lien: "Lien",
  objet: "Fiche objet",
  hologramme: "Hologramme",
  video: "Vidéo",
  youtube: "Vidéo YouTube",
  mesure: "Mesure",
};

function nouvelId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

function typePourOutil(outil: Outil): TypeRepere360 {
  return outil === "video_mur" ? "video" : outil;
}

function outilPourRepere(h: Hotspot360): Outil {
  const type = typeRepere(h);
  return type === "video" && h.coins?.length === 4 ? "video_mur" : type;
}

// Adresse d'une page du site (ex. https://www.hrz360.com/maisons/12) : gardee en adresse interne.
function normaliserLien(url: string): string {
  const u = url.trim();
  if (!u) return "";
  try {
    const adresse = new URL(u, window.location.origin);
    if (adresse.origin === window.location.origin || /(^|\.)hrz360\.com$/i.test(adresse.hostname)) {
      return adresse.pathname + adresse.search + adresse.hash;
    }
    return adresse.href;
  } catch {
    return /^https?:\/\//i.test(u) ? u : "https://" + u;
  }
}

export default function EditeurVisite360({ panoramas, onChange }: EditeurVisite360Props) {
  const { t } = useLanguage();
  const [indexActif, setIndexActif] = useState(0);
  const [enCours, setEnCours] = useState(false);
  // Placement en cours : outil choisi et points deja cliques.
  const [placement, setPlacement] = useState<{ outil: Outil; points: PositionVue[]; repereId?: string } | null>(null);
  // Repere en cours de saisie (nouveau ou existant).
  const [brouillon, setBrouillon] = useState<Hotspot360 | null>(null);
  const [envoi, setEnvoi] = useState("");

  const conteneurRef = useRef<HTMLDivElement>(null);
  const viewerRef = useRef<Viewer | null>(null);
  const urlChargeeRef = useRef("");
  const placementRef = useRef(placement);
  const panoramaActifRef = useRef<Panorama360 | undefined>(undefined);
  // Toujours la derniere version (la visionneuse est creee une seule fois).
  const terminerRef = useRef<(outil: Outil, points: PositionVue[], repereId?: string) => void>(() => {});

  const panoramaActif = panoramas[indexActif] as Panorama360 | undefined;
  const autres = panoramas.filter((p) => p.id !== panoramaActif?.id);


  // Visionneuse 360 creee une fois (quand une piece existe).
  const aDesPieces = panoramas.length > 0;
  useEffect(() => {
    if (!aDesPieces || !conteneurRef.current) return;
    const viewer = new Viewer({
      container: conteneurRef.current,
      plugins: [[MarkersPlugin, { markers: [] }]],
      navbar: ["zoom", "fullscreen"],
      defaultZoomLvl: 30,
      mousewheelCtrlKey: false,
    });
    viewerRef.current = viewer;
    urlChargeeRef.current = "";

    viewer.addEventListener("click", (e) => {
      const p = placementRef.current;
      if (!p || e.data.rightclick) return;
      const outil = OUTILS.find((o) => o.id === p.outil)!;
      const points = [...p.points, { yaw: e.data.yaw, pitch: e.data.pitch }];
      if (points.length < outil.points) {
        setPlacement({ ...p, points });
        return;
      }
      setPlacement(null);
      terminerRef.current(p.outil, points, p.repereId);
    });

    const markers = viewer.getPlugin(MarkersPlugin) as MarkersPlugin;
    markers.addEventListener("select-marker", (e) => {
      if (placementRef.current) return;
      const h = panoramaActifRef.current?.hotspots.find((x) => x.id === idRepere(e.marker.id));
      if (h) setBrouillon({ ...h });
    });

    return () => {
      viewer.destroy();
      viewerRef.current = null;
    };
  }, [aDesPieces]);

  // Photo de la piece active.
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer || !panoramaActif || urlChargeeRef.current === panoramaActif.url) return;
    const url = panoramaActif.url;
    urlChargeeRef.current = url;
    sourceAffichage(url, panoramaActif.stereo).then((source) => {
      if (viewerRef.current === viewer && urlChargeeRef.current === url) {
        viewer.setPanorama(source, { transition: false, zoom: 30 }).catch(() => {});
      }
    });
  }, [panoramaActif]);

  // Reperes affiches : ceux de la piece, le brouillon (a jour pendant la saisie) et les points cliques.
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer || !panoramaActif) return;
    const markers = viewer.getPlugin(MarkersPlugin) as MarkersPlugin;
    let liste = panoramaActif.hotspots;
    if (brouillon) {
      liste = liste.some((h) => h.id === brouillon.id) ? liste.map((h) => (h.id === brouillon.id ? brouillon : h)) : [...liste, brouillon];
    }
    if (placement?.repereId) liste = liste.filter((h) => h.id !== placement.repereId);
    const configs: MarkerConfig[] = construireMarqueurs(liste, panoramas, t, { selection: brouillon?.id, edition: true });
    placement?.points.forEach((p, i) =>
      configs.push({
        id: "point-" + i,
        position: p,
        anchor: "center center",
        html: "<span style='display:grid;place-items:center;width:26px;height:26px;border-radius:999px;background:#2563eb;color:#fff;font:700 13px system-ui;border:2px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,.5)'>" + (i + 1) + "</span>",
      })
    );
    markers.setMarkers(configs);
  }, [panoramaActif, panoramas, brouillon, placement, t]);

  function terminerPlacement(outil: Outil, points: PositionVue[], repereId?: string) {
    const piece = panoramaActifRef.current;
    if (!piece) return;
    const [premier] = points;
    const base =
      (repereId && piece.hotspots.find((h) => h.id === repereId)) ||
      ({ id: nouvelId(), label: "", panoramaCible: "", type: typePourOutil(outil) } as Hotspot360);
    const repere: Hotspot360 = { ...base, yaw: premier.yaw, pitch: premier.pitch };
    if (outil === "mesure") repere.fin = points[1];
    if (outil === "video_mur" || outil === "youtube") repere.coins = points;
    if (outil === "video") delete repere.coins;
    // Repositionnement d'un repere existant : enregistre tout de suite.
    if (repereId) {
      enregistrerRepere(repere);
      return;
    }
    setBrouillon(repere);
  }

  function commencerPlacement(outil: Outil) {
    if ((outil === "piece" || outil === "deplacement") && autres.length === 0) {
      alert(
        outil === "piece"
          ? "Ajoutez d'abord au moins 2 pièces (2 photos 360)."
          : "Ajoutez d'abord la photo 360 prise au point B (comme une nouvelle pièce, ex. « Salon - près de la fenêtre »)."
      );
      return;
    }
    setBrouillon(null);
    setPlacement({ outil, points: [] });
  }

  function enregistrerRepere(repere: Hotspot360) {
    if (!panoramaActif) return;
    const existe = panoramaActif.hotspots.some((h) => h.id === repere.id);
    const hotspots = existe ? panoramaActif.hotspots.map((h) => (h.id === repere.id ? repere : h)) : [...panoramaActif.hotspots, repere];
    onChange(panoramas.map((p) => (p.id === panoramaActif.id ? { ...p, hotspots } : p)));
  }

  function validerBrouillon() {
    if (!brouillon) return;
    const type = typeRepere(brouillon);
    const r: Hotspot360 = { ...brouillon, label: brouillon.label.trim() };
    if ((type === "piece" || type === "deplacement") && !r.panoramaCible) return alert("Choisissez la photo vers laquelle mène ce repère.");
    if (type === "lien") {
      r.lienUrl = normaliserLien(r.lienUrl || "");
      if (!r.lienUrl) return alert("Indiquez l'adresse du lien.");
      if (!r.label) return alert("Indiquez le texte du lien.");
    }
    if (type === "objet" && !r.label) return alert("Indiquez le nom de l'objet.");
    if (type === "hologramme" && !r.imageUrl) return alert("Ajoutez l'image de l'hologramme.");
    if (type === "video" && !r.videoUrl) return alert("Ajoutez la vidéo (fichier ou lien direct).");
    if (type === "video" && r.videoUrl && !/^https:\/\//i.test(r.videoUrl)) return alert("Le lien direct de la vidéo doit commencer par https://");
    if (type === "youtube") {
      const liens = (r.liensVideo || []).map((l) => l.trim()).filter(Boolean);
      const invalides = liens.filter((l) => !lireLienVideo(l));
      if (liens.length === 0) return alert("Collez au moins un lien YouTube ou Vimeo.");
      if (invalides.length) return alert("Ces liens ne sont pas des vidéos YouTube ou Vimeo :\n" + invalides.join("\n"));
      r.liensVideo = liens;
    }
    if (type === "mesure" && !r.label) return alert("Indiquez la mesure (ex. 3 m).");
    if (r.lienUrl && type !== "lien") r.lienUrl = normaliserLien(r.lienUrl);
    r.annonceur = r.annonceur?.trim() || undefined;
    enregistrerRepere(r);
    setBrouillon(null);
  }

  function supprimerRepere(id: string) {
    if (!panoramaActif || !confirm("Supprimer ce repère ?")) return;
    onChange(panoramas.map((p) => (p.id === panoramaActif.id ? { ...p, hotspots: p.hotspots.filter((h) => h.id !== id) } : p)));
    setBrouillon(null);
  }

  function montrerRepere(h: Hotspot360) {
    setBrouillon({ ...h });
    viewerRef.current?.animate({ yaw: h.yaw, pitch: h.pitch, speed: 800 });
  }

  async function envoyerFichier(fichier: File | undefined, genre: "image" | "video", champ: "imageUrl" | "videoUrl") {
    if (!fichier || !brouillon) return;
    setEnvoi(genre === "video" ? "Envoi de la vidéo..." : "Envoi de l'image...");
    try {
      const url = genre === "video" ? await uploaderVideo(fichier) : await uploaderPhoto(fichier);
      setBrouillon((b) => (b ? { ...b, [champ]: url } : b));
    } catch (err) {
      alert(texteErreur(err));
    }
    setEnvoi("");
  }

  async function ajouterPanorama(e: React.ChangeEvent<HTMLInputElement>) {
    const fichier = e.target.files?.[0];
    e.target.value = "";
    if (!fichier) return;
    const nom = prompt("Nom de cette pièce ou de ce point de vue (ex. Salon, Cuisine, Salon - près de la fenêtre)");
    if (!nom) return;

    setEnCours(true);
    try {
      // Image 360 classique : 2 fois plus large que haute. Stereo « haut/bas » (pour casque VR) :
      // carree, les deux yeux l'un au-dessus de l'autre. Detectee ici, modifiable ensuite.
      let stereo = false;
      try {
        const image = await createImageBitmap(fichier);
        stereo = Math.abs(image.width / image.height - 1) < 0.1;
        image.close();
      } catch {
        // dimensions illisibles : image classique par defaut
      }
      const url = await uploaderPhoto(fichier, { panorama: true });
      onChange([...panoramas, { id: Date.now().toString(), nom, url, hotspots: [], stereo }]);
      setIndexActif(panoramas.length);
      setBrouillon(null);
      setPlacement(null);
    } catch (err) {
      alert(texteErreur(err));
    }
    setEnCours(false);
  }

  function changerPiece(i: number) {
    setIndexActif(i);
    setBrouillon(null);
    setPlacement(null);
  }

  function renommerPiece() {
    if (!panoramaActif) return;
    const nom = prompt("Nouveau nom de la pièce", panoramaActif.nom);
    if (!nom?.trim()) return;
    onChange(panoramas.map((p) => (p.id === panoramaActif.id ? { ...p, nom: nom.trim() } : p)));
  }

  // Variantes de la vue (jour/nuit, meuble/vide...) : meme endroit, meme direction.
  async function ajouterVariante(e: React.ChangeEvent<HTMLInputElement>) {
    const fichier = e.target.files?.[0];
    e.target.value = "";
    if (!fichier || !panoramaActif) return;
    const nom = prompt("Nom de cette variante (ex. Nuit, Meublé, Décor mariage)");
    if (!nom?.trim()) return;
    setEnvoi("Envoi de la variante...");
    try {
      let stereo = false;
      try {
        const image = await createImageBitmap(fichier);
        stereo = Math.abs(image.width / image.height - 1) < 0.1;
        image.close();
      } catch {
        // dimensions illisibles : image classique
      }
      const url = await uploaderPhoto(fichier, { panorama: true });
      const variante: VariantePanorama = { id: nouvelId(), nom: nom.trim(), url, stereo };
      onChange(panoramas.map((p) => (p.id === panoramaActif.id ? { ...p, variantes: [...(p.variantes || []), variante] } : p)));
    } catch (err) {
      alert(texteErreur(err));
    }
    setEnvoi("");
  }

  function modifierVariante(id: string, modif: Partial<VariantePanorama> | null) {
    if (!panoramaActif) return;
    if (modif === null && !confirm("Supprimer cette variante ?")) return;
    const variantes = (panoramaActif.variantes || []).flatMap((v) => (v.id !== id ? [v] : modif === null ? [] : [{ ...v, ...modif }]));
    onChange(panoramas.map((p) => (p.id === panoramaActif.id ? { ...p, variantes } : p)));
  }

  function changerNomVue(nom: string) {
    if (!panoramaActif || nom.trim() === (panoramaActif.nomVue || "")) return;
    onChange(panoramas.map((p) => (p.id === panoramaActif.id ? { ...p, nomVue: nom.trim() || undefined } : p)));
  }

  function changerHauteur(hauteur: number) {
    if (!panoramaActif || !(hauteur >= 0.3 && hauteur <= 5)) return;
    onChange(panoramas.map((p) => (p.id === panoramaActif.id ? { ...p, hauteurCamera: hauteur } : p)));
  }

  function basculerStereo(stereo: boolean) {
    if (!panoramaActif) return;
    urlChargeeRef.current = "";
    onChange(panoramas.map((p) => (p.id === panoramaActif.id ? { ...p, stereo } : p)));
  }

  function supprimerPanorama(id: string) {
    if (!confirm("Supprimer cette pièce de la visite ?")) return;
    // Les reperes des autres pieces qui y menaient sont retires aussi.
    const url = panoramas.find((p) => p.id === id)?.url;
    onChange(
      panoramas
        .filter((p) => p.id !== id)
        .map((p) => ({ ...p, hotspots: p.hotspots.filter((h) => !url || h.panoramaCible !== url) }))
    );
    changerPiece(0);
  }

  useEffect(() => {
    placementRef.current = placement;
    panoramaActifRef.current = panoramaActif;
    terminerRef.current = terminerPlacement;
  });

  const outilEnCours = placement ? OUTILS.find((o) => o.id === placement.outil) : null;
  const typeBrouillon = brouillon ? typeRepere(brouillon) : null;

  return (
    <div className="rounded-xl bg-slate-800 p-4 text-white sm:p-6">
      <h3 className="mb-4 text-lg font-semibold text-white">Pièces de la visite 360</h3>

      <div className="mb-4 flex flex-wrap gap-2">
        {panoramas.map((p, i) => (
          <button
            key={p.id}
            type="button"
            onClick={() => changerPiece(i)}
            className={
              i === indexActif ? "rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white" : "rounded-lg bg-slate-700 px-4 py-2 text-sm text-white hover:bg-slate-600"
            }
          >
            {p.nom} <span className="opacity-70">({p.hotspots.length})</span>
          </button>
        ))}
      </div>

      <div className="mb-4">
        <label className="mb-2 block text-sm text-slate-300">Ajouter une pièce ou un point de vue (photo 360)</label>
        <input type="file" accept="image/*" onChange={ajouterPanorama} className="input" />
        {enCours && <p className="mt-2 text-sm text-blue-300">Envoi de la photo en cours...</p>}
      </div>

      {panoramaActif && (
        <>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-lg font-semibold text-white">{panoramaActif.nom}</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={renommerPiece} className="rounded-lg bg-slate-700 px-3 py-2 text-sm text-white hover:bg-slate-600">
                Renommer
              </button>
              <button type="button" onClick={() => supprimerPanorama(panoramaActif.id)} className="rounded-lg bg-red-600 px-3 py-2 text-sm text-white hover:bg-red-700">
                Supprimer cette pièce
              </button>
            </div>
          </div>

          <label className="mb-3 flex items-start gap-2 rounded-lg bg-slate-700/60 p-3 text-sm text-slate-200">
            <input type="checkbox" checked={!!panoramaActif.stereo} onChange={(e) => basculerStereo(e.target.checked)} className="mt-0.5" />
            <span>
              <strong>Image stéréo « haut/bas » pour casque VR</strong> (relief en 3D). Image carrée, l&apos;œil gauche en haut et l&apos;œil droit en
              bas : export « 360 stéréo » de Lumion, Enscape, Twinmotion ou D5 Render. Coché automatiquement pour une image carrée.
            </span>
          </label>

          <label className="mb-3 flex flex-wrap items-center gap-2 rounded-lg bg-slate-700/60 p-3 text-sm text-slate-200">
            <span>
              <strong>Hauteur de l&apos;appareil photo</strong> (pour le mètre des visiteurs) :
            </span>
            <input
              type="number"
              min={0.3}
              max={5}
              step={0.05}
              key={panoramaActif.id}
              defaultValue={panoramaActif.hauteurCamera ?? 1.6}
              onBlur={(e) => changerHauteur(Number(e.target.value))}
              className="input w-24 py-1"
            />
            <span>m. Sur un trépied, en général 1,50 à 1,70 m.</span>
          </label>

          <details className="mb-3 rounded-lg bg-slate-700/60 p-3 text-sm text-slate-200" open={(panoramaActif.variantes || []).length > 0}>
            <summary className="cursor-pointer font-semibold text-white">
              Variantes de cette vue ({(panoramaActif.variantes || []).length}) : jour / nuit, meublé / vide, décor mariage / conférence...
            </summary>
            <p className="mt-2 text-slate-300">
              Photos prises <strong>du même endroit et dans la même direction</strong> : les repères restent au bon endroit. Le visiteur passe de l&apos;une à
              l&apos;autre avec des boutons.
            </p>
            <label className="mt-3 flex flex-wrap items-center gap-2">
              <span>Nom de la photo principale :</span>
              <input
                key={"nom-" + panoramaActif.id}
                defaultValue={panoramaActif.nomVue || ""}
                onBlur={(e) => changerNomVue(e.target.value)}
                placeholder="Jour"
                maxLength={30}
                className="input w-40 py-1"
              />
            </label>
            <div className="mt-3 space-y-2">
              {(panoramaActif.variantes || []).map((v) => (
                <div key={v.id} className="flex flex-wrap items-center gap-3 rounded-lg bg-slate-800 px-3 py-2 text-white">
                  <span className="font-semibold text-white">{v.nom}</span>
                  <label className="flex items-center gap-1 text-xs text-slate-300">
                    <input type="checkbox" checked={!!v.illustration} onChange={(e) => modifierVariante(v.id, { illustration: e.target.checked })} />
                    Image retouchée ou générée par IA (mention « Image d&apos;illustration »)
                  </label>
                  <button type="button" onClick={() => modifierVariante(v.id, null)} className="ml-auto rounded bg-red-600 px-2 py-1 text-xs text-white hover:bg-red-700">
                    Supprimer
                  </button>
                </div>
              ))}
            </div>
            <label className="mt-3 block">
              <span className="mb-1 block text-slate-300">Ajouter une variante (photo 360) :</span>
              <input type="file" accept="image/*" onChange={ajouterVariante} className="input" />
            </label>
            {envoi && !brouillon && <p className="mt-2 text-blue-300">{envoi}</p>}
          </details>

          {/* Outils */}
          <p className="mb-2 text-sm text-slate-300">Ajouter dans la vue :</p>
          <div className="mb-3 flex flex-wrap gap-2">
            {OUTILS.map((o) => (
              <button
                key={o.id}
                type="button"
                onClick={() => commencerPlacement(o.id)}
                className={
                  placement?.outil === o.id && !placement.repereId
                    ? "rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white"
                    : "rounded-lg bg-slate-700 px-3 py-2 text-sm text-white hover:bg-slate-600"
                }
              >
                <span aria-hidden="true">{o.icone}</span> {o.nom}
              </button>
            ))}
          </div>

          {outilEnCours && (
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-emerald-600 px-4 py-3 text-sm font-semibold text-white">
              <span>
                {outilEnCours.consigne}
                {outilEnCours.points > 1 && " (point " + (placement!.points.length + 1) + " sur " + outilEnCours.points + ")"}
              </span>
              <button type="button" onClick={() => setPlacement(null)} className="rounded-md bg-white/20 px-3 py-1 text-white hover:bg-white/30">
                Annuler
              </button>
            </div>
          )}

          <div
            ref={conteneurRef}
            className="h-[60vh] min-h-[340px] w-full overflow-hidden rounded-lg"
            style={{ cursor: placement ? "crosshair" : "grab" }}
          />
          <style>{STYLES_REPERES}</style>
          <p className="mt-2 text-xs text-slate-400">
            Tournez la vue en la faisant glisser, zoomez avec la molette. Les repères sont posés exactement là où vous cliquez. Cliquez sur un repère pour le modifier.
          </p>

          {/* Formulaire du repere */}
          {brouillon && typeBrouillon && (
            <div className="mt-4 space-y-3 rounded-xl bg-white p-4 text-slate-900 ring-2 ring-blue-400">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-slate-900">{NOMS_TYPES[typeBrouillon]}</p>
                {panoramaActif.hotspots.some((h) => h.id === brouillon.id) && (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setPlacement({ outil: outilPourRepere(brouillon), points: [], repereId: brouillon.id });
                        setBrouillon(null);
                      }}
                      className="rounded-lg bg-slate-100 px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-200"
                    >
                      Déplacer
                    </button>
                    <button type="button" onClick={() => supprimerRepere(brouillon.id)} className="rounded-lg bg-red-50 px-3 py-1.5 text-sm font-semibold text-red-700 hover:bg-red-100">
                      Supprimer
                    </button>
                  </div>
                )}
              </div>

              {(typeBrouillon === "piece" || typeBrouillon === "deplacement") && (
                <>
                  <Champ titre={typeBrouillon === "piece" ? "Mène vers la pièce" : "Photo 360 prise au point B"}>
                    <select value={brouillon.panoramaCible} onChange={(e) => setBrouillon({ ...brouillon, panoramaCible: e.target.value })} className="input">
                      <option value="">Choisir...</option>
                      {autres.map((p) => (
                        <option key={p.id} value={p.url}>
                          {p.nom}
                        </option>
                      ))}
                    </select>
                  </Champ>
                  <Champ titre="Texte affiché (facultatif)" aide={typeBrouillon === "piece" ? "Par défaut, le nom de la pièce." : "Par défaut « Avancer ici » / « Move here »."}>
                    <input value={brouillon.label} onChange={(e) => setBrouillon({ ...brouillon, label: e.target.value })} className="input" maxLength={60} />
                  </Champ>
                </>
              )}

              {typeBrouillon === "lien" && (
                <>
                  <Champ titre="Texte du lien">
                    <input value={brouillon.label} onChange={(e) => setBrouillon({ ...brouillon, label: e.target.value })} className="input" maxLength={60} placeholder="Voir la vidéo du quartier" />
                  </Champ>
                  <Champ titre="Adresse" aide="Un site, une vidéo YouTube, ou un autre bien du site (copiez l'adresse de sa page).">
                    <input value={brouillon.lienUrl || ""} onChange={(e) => setBrouillon({ ...brouillon, lienUrl: e.target.value })} className="input" placeholder="https://..." />
                  </Champ>
                </>
              )}

              {typeBrouillon === "objet" && (
                <>
                  <Champ titre="Nom de l'objet">
                    <input value={brouillon.label} onChange={(e) => setBrouillon({ ...brouillon, label: e.target.value })} className="input" maxLength={60} placeholder="Table basse en bois" />
                  </Champ>
                  <ChampImage
                    titre="Photo de l'objet (facultatif)"
                    url={brouillon.imageUrl}
                    onFichier={(f) => envoyerFichier(f, "image", "imageUrl")}
                    onRetirer={() => setBrouillon({ ...brouillon, imageUrl: undefined })}
                  />
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Champ titre="Marque">
                      <input value={brouillon.marque || ""} onChange={(e) => setBrouillon({ ...brouillon, marque: e.target.value })} className="input" maxLength={60} placeholder="Samsung" />
                    </Champ>
                    <Champ titre="Provenance">
                      <input value={brouillon.provenance || ""} onChange={(e) => setBrouillon({ ...brouillon, provenance: e.target.value })} className="input" maxLength={60} placeholder="Italie" />
                    </Champ>
                  </div>
                  <Champ titre="Description">
                    <textarea value={brouillon.description || ""} onChange={(e) => setBrouillon({ ...brouillon, description: e.target.value })} className="input" maxLength={600} />
                  </Champ>
                  <Champ titre="Lien (facultatif)" aide="Ex. la page du produit chez le vendeur.">
                    <input value={brouillon.lienUrl || ""} onChange={(e) => setBrouillon({ ...brouillon, lienUrl: e.target.value })} className="input" placeholder="https://..." />
                  </Champ>
                </>
              )}

              {typeBrouillon === "hologramme" && (
                <>
                  <ChampImage
                    titre="Image de l'hologramme"
                    aide="Une image PNG sur fond transparent ou noir donne le meilleur effet (logo, affiche, produit)."
                    url={brouillon.imageUrl}
                    onFichier={(f) => envoyerFichier(f, "image", "imageUrl")}
                    onRetirer={() => setBrouillon({ ...brouillon, imageUrl: undefined })}
                  />
                  <Champ titre="Texte sous l'image (facultatif)">
                    <input value={brouillon.label} onChange={(e) => setBrouillon({ ...brouillon, label: e.target.value })} className="input" maxLength={60} placeholder="-20 % ce mois-ci" />
                  </Champ>
                  <Taille valeur={brouillon.taille || 220} min={100} max={600} onChange={(taille) => setBrouillon({ ...brouillon, taille })} />
                  <Champ titre="Lien au clic (facultatif)">
                    <input value={brouillon.lienUrl || ""} onChange={(e) => setBrouillon({ ...brouillon, lienUrl: e.target.value })} className="input" placeholder="https://..." />
                  </Champ>
                </>
              )}

              {typeBrouillon === "video" && (
                <>
                  <Champ titre="Vidéo : envoyer un fichier (.mp4, 50 Mo maximum)" aide="Elle démarre sans le son ; le visiteur la touche pour activer le son. Visible aussi dans le casque VR.">
                    <input type="file" accept="video/mp4,video/webm,video/quicktime" onChange={(e) => envoyerFichier(e.target.files?.[0], "video", "videoUrl")} className="input" />
                  </Champ>
                  <Champ
                    titre="... ou coller un lien direct vers le fichier .mp4"
                    aide="Lien vers le fichier vidéo lui-même (Bunny, Cloudflare R2, Dropbox...) : la vidéo ne pèse pas sur le site. Le lien est testé tout de suite ci-dessous. (Pour YouTube ou Vimeo, utilisez l'outil « Vidéo YouTube ».)"
                  >
                    <input
                      value={brouillon.videoUrl || ""}
                      onChange={(e) => setBrouillon({ ...brouillon, videoUrl: e.target.value.trim() })}
                      onBlur={(e) => setBrouillon({ ...brouillon, videoUrl: lienFichierVideo(e.target.value) })}
                      className="input"
                      placeholder="https://..."
                    />
                    {brouillon.videoUrl && <TestLienVideo url={brouillon.videoUrl} />}
                  </Champ>
                  <Champ titre="Titre (facultatif)">
                    <input value={brouillon.label} onChange={(e) => setBrouillon({ ...brouillon, label: e.target.value })} className="input" maxLength={60} />
                  </Champ>
                  {!brouillon.coins && (
                    <div className="text-sm">
                      <span className="mb-1 block font-semibold text-slate-700">Style</span>
                      <span className="flex flex-wrap gap-2">
                        {(
                          [
                            ["ecran", "📺 Écran"],
                            ["hologramme", "✨ Hologramme (semi-transparent, lumineux)"],
                          ] as const
                        ).map(([valeur, nom]) => (
                          <button
                            key={valeur}
                            type="button"
                            onClick={() => setBrouillon({ ...brouillon, styleVideo: valeur })}
                            className={
                              (brouillon.styleVideo || "ecran") === valeur
                                ? "rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-semibold text-white"
                                : "rounded-lg bg-slate-100 px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-200"
                            }
                          >
                            {nom}
                          </button>
                        ))}
                      </span>
                    </div>
                  )}
                  {!brouillon.coins && <Taille valeur={brouillon.taille || 320} min={160} max={800} onChange={(taille) => setBrouillon({ ...brouillon, taille })} />}
                </>
              )}

              {typeBrouillon === "youtube" && (
                <>
                  <Champ
                    titre="Liens des vidéos YouTube ou Vimeo (un par ligne)"
                    aide="Plusieurs liens : le visiteur passe de l'une à l'autre avec des flèches. L'image de la première vidéo s'affiche dans le rectangle. Rien ne pèse sur le site. Dans le casque VR, ces vidéos ne peuvent pas être lues."
                  >
                    <textarea
                      value={(brouillon.liensVideo || []).join("\n")}
                      onChange={(e) => setBrouillon({ ...brouillon, liensVideo: e.target.value.split("\n") })}
                      className="input"
                      placeholder={"https://www.youtube.com/watch?v=...\nhttps://youtu.be/..."}
                    />
                  </Champ>
                  <Champ titre="Titre (facultatif)">
                    <input value={brouillon.label} onChange={(e) => setBrouillon({ ...brouillon, label: e.target.value })} className="input" maxLength={60} placeholder="Présentation du quartier" />
                  </Champ>
                </>
              )}

              {(typeBrouillon === "objet" || typeBrouillon === "hologramme" || typeBrouillon === "video" || typeBrouillon === "youtube") && (
                <div className="rounded-lg bg-amber-50 p-3 ring-1 ring-amber-200">
                  <p className="mb-2 text-sm font-semibold text-amber-900">Régie publicitaire (facultatif)</p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Champ titre="Annonceur" aide="Marque ou magasin qui paie cette publicité. La mention « Publicité » s'affiche, et les affichages et clics sont comptés dans les statistiques.">
                      <input
                        value={brouillon.annonceur || ""}
                        onChange={(e) => setBrouillon({ ...brouillon, annonceur: e.target.value || undefined })}
                        className="input"
                        maxLength={80}
                        placeholder="Ex. Meubles Kin Design"
                      />
                    </Champ>
                    {typeBrouillon === "objet" && (
                      <Champ titre="Bouton de la fiche" aide="Mène au lien indiqué plus haut.">
                        <select
                          value={brouillon.bouton || "voir"}
                          onChange={(e) => setBrouillon({ ...brouillon, bouton: e.target.value as Hotspot360["bouton"] })}
                          className="input"
                        >
                          <option value="voir">Voir</option>
                          <option value="acheter">Acheter</option>
                          <option value="offre">Voir l&apos;offre</option>
                          <option value="reserver">Réserver</option>
                        </select>
                      </Champ>
                    )}
                  </div>
                </div>
              )}

              {typeBrouillon === "mesure" && (
                <Champ titre="Mesure affichée" aide="Ex. « 3 m » au sol, « 2,80 m » de hauteur sous plafond.">
                  <input value={brouillon.label} onChange={(e) => setBrouillon({ ...brouillon, label: e.target.value })} className="input" maxLength={20} placeholder="3 m" />
                </Champ>
              )}

              {envoi && <p className="text-sm text-blue-700">{envoi}</p>}
              <div className="flex gap-2">
                <button type="button" onClick={validerBrouillon} disabled={!!envoi} className="rounded-lg bg-blue-600 px-5 py-2 font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
                  Enregistrer
                </button>
                <button type="button" onClick={() => setBrouillon(null)} className="rounded-lg px-4 py-2 font-semibold text-slate-600 hover:bg-slate-100">
                  Annuler
                </button>
              </div>
            </div>
          )}

          {panoramaActif.hotspots.length > 0 && (
            <div className="mt-4">
              <p className="mb-2 text-sm text-slate-300">Repères de cette pièce :</p>
              <div className="space-y-2">
                {panoramaActif.hotspots.map((h) => {
                  const cible = panoramas.find((p) => p.url === h.panoramaCible);
                  return (
                    <div key={h.id} className="flex items-center justify-between gap-2 rounded-lg bg-slate-700 px-3 py-2 text-sm text-white">
                      <button type="button" onClick={() => montrerRepere(h)} className="text-left text-white hover:underline">
                        <span className="text-slate-300">{NOMS_TYPES[typeRepere(h)]} :</span> {h.label || cible?.nom || "—"}
                        {typeRepere(h) === "piece" && cible && h.label && <span className="text-slate-300"> → {cible.nom}</span>}
                      </button>
                      <button type="button" onClick={() => supprimerRepere(h.id)} className="rounded bg-red-600 px-2 py-1 text-xs text-white hover:bg-red-700">
                        Supprimer
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}

      {panoramas.length === 0 && <p className="text-slate-300">Ajoutez une première photo 360 pour commencer.</p>}
    </div>
  );
}

// Lien de partage Dropbox (?dl=0) -> lien vers le fichier lui-meme.
function lienFichierVideo(lien: string): string {
  const l = lien.trim();
  if (/^https:\/\/(www\.)?dropbox\.com\//i.test(l)) return l.replace(/([?&])dl=0/, "$1raw=1").replace(/([?&])dl=1/, "$1raw=1") + (/[?&](raw|dl)=/.test(l) ? "" : (l.includes("?") ? "&" : "?") + "raw=1");
  return l;
}

type ResultatTest = "partout" | "bloque" | "illisible";

// Essaie la video comme le fera la visite 360 (et le casque) : chargement « crossOrigin ».
// Si l'hebergeur ne l'autorise pas, la video ne s'afficherait pas dans la visite.
function essayerVideo(url: string, croise: boolean): Promise<boolean> {
  return new Promise((resoudre) => {
    const v = document.createElement("video");
    if (croise) v.crossOrigin = "anonymous";
    v.muted = true;
    v.preload = "metadata";
    const fin = (ok: boolean) => {
      clearTimeout(minuterie);
      v.removeAttribute("src");
      v.load();
      resoudre(ok);
    };
    const minuterie = setTimeout(() => fin(false), 15000);
    v.onloadedmetadata = () => fin(true);
    v.onerror = () => fin(false);
    v.src = url;
  });
}

function TestLienVideo({ url }: { url: string }) {
  const [resultat, setResultat] = useState<{ url: string; etat: ResultatTest } | null>(null);
  useEffect(() => {
    if (!/^https:\/\//i.test(url)) return;
    let actif = true;
    (async () => {
      const etat: ResultatTest = (await essayerVideo(url, true)) ? "partout" : (await essayerVideo(url, false)) ? "bloque" : "illisible";
      if (actif) setResultat({ url, etat });
    })();
    return () => {
      actif = false;
    };
  }, [url]);

  if (!/^https:\/\//i.test(url)) return <span className="mt-1 block text-xs text-red-700">Le lien doit commencer par https://</span>;
  if (resultat?.url !== url) return <span className="mt-1 block text-xs text-slate-500">Test du lien en cours...</span>;
  if (resultat.etat === "partout") return <span className="mt-1 block text-xs font-semibold text-emerald-700">✓ Vidéo lisible partout : téléphone, ordinateur et casque VR.</span>;
  if (resultat.etat === "bloque")
    return (
      <span className="mt-1 block rounded-lg bg-amber-50 p-2 text-xs text-amber-900 ring-1 ring-amber-200">
        ⚠ La vidéo existe, mais son hébergeur interdit de l&apos;afficher dans une visite 360 (réglage « CORS »). Activez « CORS » chez l&apos;hébergeur, ou envoyez plutôt le fichier ci-dessus.
      </span>
    );
  return (
    <span className="mt-1 block rounded-lg bg-red-50 p-2 text-xs text-red-800 ring-1 ring-red-200">
      ✗ Ce lien ne mène pas à un fichier vidéo lisible. Il faut le lien du fichier lui-même (qui se termine souvent par .mp4), pas celui d&apos;une page web.
    </span>
  );
}

function Champ({ titre, aide, children }: { titre: string; aide?: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-semibold text-slate-700">{titre}</span>
      {children}
      {aide && <span className="mt-1 block text-xs text-slate-500">{aide}</span>}
    </label>
  );
}

function ChampImage({ titre, aide, url, onFichier, onRetirer }: { titre: string; aide?: string; url?: string; onFichier: (f: File | undefined) => void; onRetirer: () => void }) {
  return (
    <Champ titre={titre} aide={aide}>
      {url ? (
        <span className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url} alt="" className="h-16 w-16 rounded-lg bg-slate-900 object-contain" />
          <button type="button" onClick={onRetirer} className="rounded-lg bg-slate-100 px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-200">
            Changer
          </button>
        </span>
      ) : (
        <input type="file" accept="image/*" onChange={(e) => onFichier(e.target.files?.[0])} className="input" />
      )}
    </Champ>
  );
}

function Taille({ valeur, min, max, onChange }: { valeur: number; min: number; max: number; onChange: (v: number) => void }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-semibold text-slate-700">Taille</span>
      <input type="range" min={min} max={max} step={10} value={valeur} onChange={(e) => onChange(Number(e.target.value))} className="w-full" />
    </label>
  );
}
