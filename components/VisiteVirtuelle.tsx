"use client";

import Traduit from "./Traduit";
import { useEffect, useRef, useState } from "react";
import type { Marker } from "@photo-sphere-viewer/markers-plugin";
import { Viewer } from "@photo-sphere-viewer/core";
import { MarkersPlugin } from "@photo-sphere-viewer/markers-plugin";
import { GyroscopePlugin } from "@photo-sphere-viewer/gyroscope-plugin";
import "@photo-sphere-viewer/core/index.css";
import "@photo-sphere-viewer/markers-plugin/index.css";
import { Hotspot360, Panorama360, RepereMaquette } from "@/types";
import VisionneuseMaquette3D from "./VisionneuseMaquette3D";
import { sourceAffichage } from "@/lib/panoramaStereo";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { pagePrecedente } from "@/lib/pagePrecedente";
import { useLanguage } from "@/lib/LanguageContext";
import { adresseVue, vueDepuisAdresse } from "@/lib/partageVue";
import { adresseLecteur, videosDepuisLiens } from "@/lib/videosEnLigne";
import PanneauEnsemble, { LienEnsemble, type VideoGuide } from "./PanneauEnsemble";
import { creerDetourage, type Detourage } from "@/lib/detourageVert";
import GuideIA, { BienGuide } from "./GuideIA";
import { noterEvenement } from "@/lib/statsVisite";
import { useAuth } from "@/lib/AuthContext";
import { chargerMonProfilAdmin } from "@/lib/sessionAdmin";
import { peutGuiderIci, type SectionAdmin } from "@/lib/permissions";

// Qui peut guider cette visite, en plus de l'admin principal (chantier d'immeuble : section maisons).
const SECTIONS_GUIDE: Record<string, SectionAdmin[]> = {
  maison: ["maisons"],
  hotel: ["hotels"],
  chambre: ["hotels", "chambres"],
  salle: ["salles"],
};
import { DUREE_FLECHE_360, type EtatVue, type Fleche360, type ModeVisite, type PositionInvite } from "@/lib/visiteEnsemble";
import { HAUTEUR_CAMERA_DEFAUT, distanceSol, estAuSol, formaterMetres } from "@/lib/metre";
import type { PositionVue } from "@/types";
import { STYLES_REPERES, construireMarqueurs, marqueursMetre, estMedia, iconePourPiece, idRepere, ouvrirLien, svg, typeRepere } from "@/lib/marqueurs360";

export type Hotspot = Hotspot360;

interface VisiteVirtuelleProps {
  panoramaUrl: string;
  hotspots: Hotspot[];
  // Liste des pieces de la visite : sert a afficher le vrai nom (et l'icone) de la piece
  // vers laquelle mene chaque repere, ainsi que la piece actuelle.
  panoramas?: Panorama360[];
  onChangerPanorama: (nouvellePanoramaUrl: string) => void;
  // Page de la fiche, pour le bouton « Quitter la visite » (en haut a gauche, a cote de « Voir en VR »).
  adresseQuitter: string;
  // Appartement d'un immeuble : sa position sur la maquette 3D (bouton « Situer l'appartement »).
  emplacement?: EmplacementAppartement;
  // Bien visite : active le guide IA (questions sur le bien).
  bien?: BienGuide;
}

export interface EmplacementAppartement {
  maquetteUrl: string;
  nomImmeuble: string;
  repere: RepereMaquette;
}

const AUCUNE_PIECE: Panorama360[] = [];

// Safari iOS ajoute requestPermission() sur DeviceOrientationEvent (absent des types standards).
type OrientationIOS = { requestPermission?: () => Promise<string> };

export default function VisiteVirtuelle({
  panoramaUrl,
  hotspots,
  panoramas = AUCUNE_PIECE,
  onChangerPanorama,
  adresseQuitter,
  emplacement,
  bien,
}: VisiteVirtuelleProps) {
  const [guideOuvert, setGuideOuvert] = useState(false);
  const bienRef = useRef(bien);
  const { t, langue } = useLanguage();
  const router = useRouter();

  // « Quitter la visite » : si l'on vient de la fiche, on revient en arriere ; sinon on la
  // remplace. Ainsi, le bouton Retour ne ramene plus dans la visite qu'on vient de quitter.
  function quitterVisite(e: React.MouseEvent) {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    const cible = adresseQuitter.split(/[?#]/)[0];
    if (pagePrecedente() === cible && window.history.length > 1) router.back();
    else router.replace(adresseQuitter);
  }
  // Metre du visiteur : null = ferme, sinon les points poses au sol.
  const [metre, setMetre] = useState<PositionVue[] | null>(null);
  const metreRef = useRef(metre);
  const [alerteSol, setAlerteSol] = useState(false);
  const tRef = useRef(t);
  const [emplacementOuvert, setEmplacementOuvert] = useState(false);
  // Fiche d'un objet (table, television...) ouverte par un clic sur son repere.
  const [fiche, setFiche] = useState<Hotspot360 | null>(null);
  // Lecteur YouTube / Vimeo ouvert depuis un rectangle video (plusieurs videos possibles).
  const [lecteur, setLecteur] = useState<{ repere: Hotspot360; index: number } | null>(null);
  // Variante affichee de la piece (null = photo principale).
  const [variante, setVariante] = useState<string | null>(null);
  const varianteAfficheeRef = useRef<string | null>(null);
  // Deplacement A -> B : la vue « avance » vers la fleche avant de changer de photo.
  const avanceeRef = useRef(false);
  // Videos et hologrammes fermes par le visiteur (✕), ou tous masques (choix memorise).
  const [masques, setMasques] = useState<ReadonlySet<string>>(() => new Set());
  const [masquerMedias, setMasquerMedias] = useState(() => {
    try {
      return typeof window !== "undefined" && localStorage.getItem("h360-masquer-medias") === "1";
    } catch {
      return false;
    }
  });
  const optionsRef = useRef({ masques, masquerMedias });
  // Partage de la vue : petit menu (WhatsApp, copier) quand le partage du telephone n'existe pas.
  const [partage, setPartage] = useState<{ url: string; copie: boolean } | null>(null);
  // Visite accompagnee : session en cours, et pour un invite, s'il suit la vue du guide.
  const ensembleRef = useRef<LienEnsemble | null>(null);
  const [demandeEnsemble, setDemandeEnsemble] = useState(0);
  // Administrateur connecte : peut lancer une visite accompagnee (les visiteurs la demandent).
  const { user } = useAuth();
  const [estAdmin, setEstAdmin] = useState(false);
  useEffect(() => {
    if (!user) return;
    let actif = true;
    chargerMonProfilAdmin()
      .then((p) => actif && setEstAdmin(peutGuiderIci(p, SECTIONS_GUIDE[bienRef.current?.type || ""] || ["maisons"])))
      .catch(() => {});
    return () => {
      actif = false;
    };
  }, [user]);
  const peutGuider = !!user && estAdmin;
  const [suivreGuide, setSuivreGuide] = useState(true);
  const suivreGuideRef = useRef(true);
  const derniereVueGuideRef = useRef<EtatVue | null>(null);
  const varianteRef = useRef<string | null>(null);
  const setVarianteRef = useRef(setVariante);
  const containerRef = useRef<HTMLDivElement>(null);
  const viewerRef = useRef<Viewer | null>(null);
  const urlAfficheeRef = useRef(panoramaUrl);
  const hotspotsRef = useRef(hotspots);
  const onChangerPanoramaRef = useRef(onChangerPanorama);
  // Vrai tant que le visiteur veut le gyroscope : il est alors relance automatiquement
  // apres chaque glissement du doigt (la librairie le coupe des qu'on touche l'ecran).
  const gyroVouluRef = useRef(false);
  const doigtsPosesRef = useRef(new Set<number>());
  const permissionIOSRef = useRef(false);
  const [gyroDisponible, setGyroDisponible] = useState(false);
  const [gyroActif, setGyroActif] = useState(false);
  const panoramasRef = useRef(panoramas);
  // Casque VR (Meta Quest...) : module VR precharge des que l'appareil est reconnu compatible,
  // pour que le casque s'ouvre sans attente au clic.
  const moduleVRRef = useRef<Promise<typeof import("@/lib/visiteVR")> | null>(null);
  const [vrPossible, setVrPossible] = useState(false);
  const [enVR, setEnVR] = useState(false);
  // Casque ouvert pendant une visite accompagnee : emmene le casque dans la piece du guide.
  const piloteVRRef = useRef<((url: string, nomGuide?: string, regard?: { yaw: number; pitch: number } | null) => void) | null>(null);

  // --- Video du guide en direct (fond vert efface) ---
  // Il se tient a sa place dans chaque piece (marqueur dans la photo 360) ; sans place choisie
  // dans la piece, il apparait dans une bulle en bas de l'ecran.
  const [videoGuide, setVideoGuide] = useState<VideoGuide | null>(null);
  const [sonGuideBloque, setSonGuideBloque] = useState(false);
  const [guideEnBulle, setGuideEnBulle] = useState(false);
  const [guideAilleurs, setGuideAilleurs] = useState<string | null>(null);
  const videoGuideRef = useRef<VideoGuide | null>(null);
  const silhouetteRef = useRef<{ video: HTMLVideoElement; detourage: Detourage; conteneur: HTMLDivElement } | null>(null);
  const bulleGuideRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    videoGuideRef.current = videoGuide;
  });
  const fluxGuide = videoGuide?.flux || null;
  const guideMoi = !!videoGuide?.moi;
  useEffect(() => {
    if (!fluxGuide) return;
    const video = document.createElement("video");
    video.playsInline = true;
    video.autoplay = true;
    // Le guide se voit sans s'entendre (pas d'echo).
    video.muted = guideMoi;
    video.srcObject = fluxGuide;
    video.play().catch(() => {
      // Son bloque par le navigateur : image sans le son, bouton pour l'activer.
      video.muted = true;
      video.play().catch(() => {});
      if (!guideMoi) setSonGuideBloque(true);
    });
    const detourage = creerDetourage(video);
    const conteneur = document.createElement("div");
    conteneur.style.pointerEvents = "none";
    conteneur.style.position = "relative";
    detourage.canvas.style.width = "100%";
    detourage.canvas.style.height = "100%";
    detourage.canvas.style.display = "block";
    conteneur.appendChild(detourage.canvas);
    silhouetteRef.current = { video, detourage, conteneur };
    return () => {
      silhouetteRef.current = null;
      detourage.arreter();
      video.srcObject = null;
      conteneur.remove();
      setSonGuideBloque(false);
      const markers = viewerRef.current?.getPlugin(MarkersPlugin) as MarkersPlugin | undefined;
      try {
        markers?.removeMarker("h360-guide-video");
      } catch {
        // deja retire
      }
    };
  }, [fluxGuide, guideMoi]);

  // Place la silhouette 3 fois par seconde : dans la piece (taille d'une personne a ~2,2 m)
  // ou dans la bulle. Les reperes de la piece peuvent etre remplaces : on la remet si besoin.
  useEffect(() => {
    if (!fluxGuide) return;
    const minuterie = setInterval(() => {
      const viewer = viewerRef.current;
      const s = silhouetteRef.current;
      const info = videoGuideRef.current;
      if (!viewer || !s || !info) return;
      const markers = viewer.getPlugin(MarkersPlugin) as MarkersPlugin;
      const proportion = s.detourage.proportion() || 9 / 16;
      // Invite qui n'est pas dans la piece du guide : le guide reste dans la bulle (il explique ailleurs).
      const urlGuide = derniereVueGuideRef.current?.url;
      const ailleurs = !info.moi && !!urlGuide && urlGuide !== urlAfficheeRef.current;
      setGuideAilleurs(ailleurs ? panoramasRef.current.find((p) => p.url === urlGuide)?.nom || "" : null);
      const place = ailleurs ? undefined : info.places[urlAfficheeRef.current];
      let existe = false;
      try {
        existe = !!markers.getMarker("h360-guide-video");
      } catch {
        existe = false;
      }
      if (place === undefined) {
        if (existe) markers.removeMarker("h360-guide-video");
        setGuideEnBulle(true);
        const bulle = bulleGuideRef.current;
        if (bulle && s.conteneur.parentElement !== bulle) bulle.appendChild(s.conteneur);
        s.conteneur.style.height = "100%";
        s.conteneur.style.width = "100%";
        return;
      }
      setGuideEnBulle(false);
      const hauteurCamera = panoramasRef.current.find((p) => p.url === urlAfficheeRef.current)?.hauteurCamera || HAUTEUR_CAMERA_DEFAUT;
      const distance = 2.2;
      const piedsPitch = -Math.atan(hauteurCamera / distance);
      const angle = Math.atan(hauteurCamera / distance) + Math.atan((1.75 - hauteurCamera) / distance);
      const vFov = ((viewer.state.vFov || 60) * Math.PI) / 180;
      const hauteur = Math.max(40, Math.round((angle / vFov) * viewer.state.size.height));
      s.conteneur.style.height = hauteur + "px";
      s.conteneur.style.width = Math.round(hauteur * proportion) + "px";
      const position = { yaw: place, pitch: piedsPitch };
      if (!existe) {
        markers.addMarker({ id: "h360-guide-video", element: s.conteneur, position, anchor: "bottom center", zIndex: 5 });
      } else {
        const m = markers.getMarker("h360-guide-video");
        const p = m.config.position as { yaw?: number; pitch?: number };
        if (p.yaw !== position.yaw || p.pitch !== position.pitch) markers.updateMarker({ id: "h360-guide-video", position });
      }
    }, 330);
    return () => clearInterval(minuterie);
  }, [fluxGuide]);

  // --- Visite accompagnee : mode (verrouillee / libre), fleche du guide, clients suivis ---
  // Verrouillee (par defaut) : tout le monde reste dans la piece du guide, meme dans un casque.
  const [modeVisite, setModeVisite] = useState<ModeVisite>("verrou");
  const modeVisiteRef = useRef<ModeVisite>("verrou");
  const [enSession, setEnSession] = useState<{ guide: boolean } | null>(null);
  const flecheRef = useRef<Fleche360 | null>(null);
  const [montrer, setMontrer] = useState(false);
  const montrerRef = useRef(false);
  const [clients, setClients] = useState<PositionInvite[]>([]);
  const [regardsHors, setRegardsHors] = useState<{ id: string; nom: string; cote: number }[]>([]);
  const [messageVerrou, setMessageVerrou] = useState(false);
  const enVRRef = useRef(false);
  const urlVRRef = useRef("");
  const marqueursRegardRef = useRef(new Set<string>());

  const inviteVerrouille = () => !!ensembleRef.current && !ensembleRef.current.guide && modeVisiteRef.current === "verrou";
  function signalerVerrou() {
    setMessageVerrou(true);
    setTimeout(() => setMessageVerrou(false), 2500);
  }

  function recevoirMode(mode: ModeVisite) {
    modeVisiteRef.current = mode;
    setModeVisite(mode);
    // Verrouillee : l'invite revient tout de suite dans la piece du guide.
    if (mode === "verrou" && ensembleRef.current && !ensembleRef.current.guide && derniereVueGuideRef.current) {
      recevoirVueGuideRef.current(derniereVueGuideRef.current);
    }
  }

  function recevoirRassembler(url: string) {
    if (!panoramasRef.current.some((p) => p.url === url)) return;
    setSuivreGuide(true);
    suivreGuideRef.current = true;
    const vue = derniereVueGuideRef.current;
    if (enVRRef.current) piloteVRRef.current?.(url, undefined, vue && vue.url === url ? { yaw: vue.yaw, pitch: vue.pitch } : null);
    else if (url !== urlAfficheeRef.current) onChangerPanoramaRef.current(url);
    else appliquerVueGuideRef.current(vue);
  }

  function recevoirFleche(f: Fleche360) {
    flecheRef.current = f;
  }

  // Invite : sa piece et son regard partent vers le guide.
  function envoyerMaPosition() {
    const lien = ensembleRef.current;
    const viewer = viewerRef.current;
    if (!lien || lien.guide || enVRRef.current || !viewer) return;
    const p = viewer.getPosition();
    lien.envoyerPosition({ url: urlAfficheeRef.current, yaw: p.yaw, pitch: p.pitch, casque: false });
  }
  const envoyerMaPositionRef = useRef(envoyerMaPosition);
  useEffect(() => {
    envoyerMaPositionRef.current = envoyerMaPosition;
  });
  useEffect(() => {
    if (!enSession || enSession.guide) return;
    const minuterie = setInterval(() => envoyerMaPositionRef.current(), 2000);
    return () => clearInterval(minuterie);
  }, [enSession]);
  useEffect(() => {
    if (enSession && !enSession.guide) setTimeout(() => envoyerMaPositionRef.current(), 800);
  }, [panoramaUrl, enSession]);

  // Fleche (tout le monde) et regard des clients (guide), 3 fois par seconde.
  useEffect(() => {
    if (!enSession) return;
    const marqueursRegard = marqueursRegardRef.current;
    const minuterie = setInterval(() => {
      const viewer = viewerRef.current;
      if (!viewer) return;
      const markers = viewer.getPlugin(MarkersPlugin) as MarkersPlugin;
      const existe = (id: string) => {
        try {
          return !!markers.getMarker(id);
        } catch {
          return false;
        }
      };
      const ici = urlAfficheeRef.current;
      // Fleche du guide : 20 s, dans sa piece.
      const f = flecheRef.current;
      const flecheVisible = !!f && f.url === ici && Date.now() - f.recu < DUREE_FLECHE_360;
      if (!flecheVisible && existe("h360-fleche360")) markers.removeMarker("h360-fleche360");
      if (flecheVisible && f) {
        const html = '<div class="h360-fleche360"><span class="h360-fleche360-nom"></span><span class="h360-fleche360-pointe">▼</span></div>';
        if (!existe("h360-fleche360") || markers.getMarker("h360-fleche360").data !== f.id) {
          if (existe("h360-fleche360")) markers.removeMarker("h360-fleche360");
          markers.addMarker({ id: "h360-fleche360", html, position: { yaw: f.yaw, pitch: f.pitch }, anchor: "bottom center", data: f.id, zIndex: 6 });
          const nom = markers.getMarker("h360-fleche360").domElement?.querySelector(".h360-fleche360-nom");
          if (nom) nom.textContent = f.nom;
        }
      }
      if (!enSession.guide) return;
      // Guide : ou sont les clients, et ou regardent-ils.
      const liste = (ensembleRef.current?.positions() || []).filter((p) => Date.now() - p.recu < 10000);
      setClients((avant) => (JSON.stringify(avant.map((c) => [c.id, c.url, c.question, c.casque])) === JSON.stringify(liste.map((c) => [c.id, c.url, c.question, c.casque])) ? avant : liste));
      const vus = new Set<string>();
      const hors: { id: string; nom: string; cote: number }[] = [];
      const vue = viewer.getPosition();
      const demiChamp = (((viewer.state.hFov || 90) * Math.PI) / 180) / 2;
      for (const c of liste) {
        if (c.url !== ici) continue;
        const id = "h360-regard-" + c.id;
        vus.add(id);
        if (!existe(id)) {
          markers.addMarker({ id, html: '<div class="h360-regard-client"><span class="h360-regard-rond"></span><span class="h360-regard-nom"></span></div>', position: { yaw: c.yaw, pitch: c.pitch }, anchor: "center center", zIndex: 6 });
          const nom = markers.getMarker(id).domElement?.querySelector(".h360-regard-nom");
          if (nom) nom.textContent = c.nom;
          marqueursRegard.add(id);
        } else {
          markers.updateMarker({ id, position: { yaw: c.yaw, pitch: c.pitch } });
        }
        let ecart = c.yaw - vue.yaw;
        while (ecart > Math.PI) ecart -= 2 * Math.PI;
        while (ecart < -Math.PI) ecart += 2 * Math.PI;
        if (Math.abs(ecart) > demiChamp) hors.push({ id: c.id, nom: c.nom, cote: ecart < 0 ? -1 : 1 });
      }
      for (const id of [...marqueursRegard]) {
        if (!vus.has(id)) {
          if (existe(id)) markers.removeMarker(id);
          marqueursRegard.delete(id);
        }
      }
      setRegardsHors((avant) => (JSON.stringify(avant) === JSON.stringify(hors) ? avant : hors));
    }, 330);
    return () => {
      clearInterval(minuterie);
      const markers = viewerRef.current?.getPlugin(MarkersPlugin) as MarkersPlugin | undefined;
      for (const id of ["h360-fleche360", ...marqueursRegard]) {
        try {
          markers?.removeMarker(id);
        } catch {
          // deja retire
        }
      }
      marqueursRegard.clear();
      setClients([]);
      setRegardsHors([]);
    };
  }, [enSession]);

  // Guide : voir exactement ce que voit un client.
  function voirCommeClient(c: PositionInvite) {
    const viewer = viewerRef.current;
    if (!viewer) return;
    if (c.url !== urlAfficheeRef.current) {
      onChangerPanoramaRef.current(c.url);
      setTimeout(() => {
        const p = ensembleRef.current?.positions().find((x) => x.id === c.id) || c;
        viewerRef.current?.animate({ yaw: p.yaw, pitch: p.pitch, speed: 400 });
      }, 1600);
      return;
    }
    viewer.animate({ yaw: c.yaw, pitch: c.pitch, speed: 400 });
  }

  function basculerMontrer() {
    montrerRef.current = !montrerRef.current;
    setMontrer(montrerRef.current);
  }

  function entendreGuide() {
    const s = silhouetteRef.current;
    if (!s) return;
    s.video.muted = false;
    s.video.play().then(() => setSonGuideBloque(false)).catch(() => {});
  }

  useEffect(() => {
    hotspotsRef.current = hotspots;
    onChangerPanoramaRef.current = onChangerPanorama;
    panoramasRef.current = panoramas;
    tRef.current = t;
    optionsRef.current = { masques, masquerMedias };
    metreRef.current = metre;
    varianteRef.current = variante;
    suivreGuideRef.current = suivreGuide;
    bienRef.current = bien;
  });

  // Statistiques : piece vue, et publicites qui y sont affichees.
  useEffect(() => {
    const piece = panoramas.find((p) => p.url === panoramaUrl);
    if (!piece) return;
    noterEvenement(bien, "vue_piece", { piece: piece.nom });
    for (const h of piece.hotspots) {
      if (h.annonceur) noterEvenement(bien, "affichage_pub", { piece: piece.nom, repere: h.id, libelle: h.label, annonceur: h.annonceur });
    }
  }, [panoramaUrl, panoramas, bien]);

  // --- Visite accompagnee ---
  function etatActuel(): EtatVue | null {
    const viewer = viewerRef.current;
    if (!viewer) return null;
    const position = viewer.getPosition();
    return { url: urlAfficheeRef.current, variante: varianteRef.current, yaw: position.yaw, pitch: position.pitch, zoom: viewer.getZoomLevel() };
  }
  const etatActuelRef = useRef(etatActuel);
  useEffect(() => {
    etatActuelRef.current = etatActuel;
  });

  // Invite : applique la vue du guide (piece, variante, direction, zoom).
  function appliquerVueGuide(etat: EtatVue | null) {
    const viewer = viewerRef.current;
    if (!viewer || !etat || enVRRef.current) return;
    // Verrouillee : la piece suit toujours le guide (le regard, lui, peut rester libre).
    const verrou = modeVisiteRef.current === "verrou";
    if (!suivreGuideRef.current && !verrou) return;
    if (etat.url !== urlAfficheeRef.current) {
      // La rotation sera appliquee une fois la nouvelle piece chargee.
      if (panoramasRef.current.some((p) => p.url === etat.url)) onChangerPanoramaRef.current(etat.url);
      return;
    }
    if (!suivreGuideRef.current) return;
    if (etat.variante !== varianteRef.current) setVarianteRef.current(etat.variante);
    viewer.animate({ yaw: etat.yaw, pitch: etat.pitch, zoom: etat.zoom, speed: 250 });
  }
  const appliquerVueGuideRef = useRef(appliquerVueGuide);
  useEffect(() => {
    appliquerVueGuideRef.current = appliquerVueGuide;
  });

  function recevoirVueGuide(etat: EtatVue, nomGuide?: string) {
    derniereVueGuideRef.current = etat;
    // Casque : visite verrouillee -> on suit la piece du guide ; libre -> le client reste ou il est
    // (le cercle du regard du guide n'apparait que dans la meme piece).
    const urlCasque = modeVisiteRef.current === "verrou" ? etat.url : urlVRRef.current || etat.url;
    piloteVRRef.current?.(urlCasque, nomGuide, urlCasque === etat.url ? { yaw: etat.yaw, pitch: etat.pitch } : null);
    appliquerVueGuide(etat);
  }
  const inviteVerrouilleRef = useRef(inviteVerrouille);
  const signalerVerrouRef = useRef(signalerVerrou);
  useEffect(() => {
    inviteVerrouilleRef.current = inviteVerrouille;
    signalerVerrouRef.current = signalerVerrou;
  });
  const recevoirVueGuideRef = useRef(recevoirVueGuide);
  useEffect(() => {
    recevoirVueGuideRef.current = recevoirVueGuide;
  });

  function changerSessionEnsemble(lien: LienEnsemble | null) {
    ensembleRef.current = lien;
    setEnSession(lien ? { guide: lien.guide } : null);
    flecheRef.current = null;
    montrerRef.current = false;
    setMontrer(false);
    if (lien) noterEvenement(bien, "ensemble");
    setSuivreGuide(true);
    derniereVueGuideRef.current = null;
    if (lien && !lien.guide) {
      // Le gyroscope de l'invite ferait tourner sa vue : on le coupe pendant qu'il suit le guide.
      gyroVouluRef.current = false;
      const viewer = viewerRef.current;
      (viewer?.getPlugin(GyroscopePlugin) as GyroscopePlugin | undefined)?.stop();
    }
    if (lien?.guide) {
      const etat = etatActuel();
      if (etat) lien.envoyerVue(etat);
    }
  }

  function suivreDeNouveau() {
    setSuivreGuide(true);
    suivreGuideRef.current = true;
    appliquerVueGuide(derniereVueGuideRef.current);
  }

  useEffect(() => {
    if (!navigator.xr) return;
    navigator.xr
      .isSessionSupported("immersive-vr")
      .then((oui) => {
        if (!oui) return;
        moduleVRRef.current = import("@/lib/visiteVR");
        setVrPossible(true);
      })
      .catch(() => {});
  }, []);

  async function ouvrirVR() {
    if (!moduleVRRef.current || enVR) return;
    noterEvenement(bien, "vr");
    setEnVR(true);
    enVRRef.current = true;
    try {
      const { lancerVisiteVR } = await moduleVRRef.current;
      const urlDepartVR =
        ensembleRef.current && !ensembleRef.current.guide && panoramasRef.current.some((p) => p.url === derniereVueGuideRef.current?.url)
          ? derniereVueGuideRef.current!.url
          : urlAfficheeRef.current;
      urlVRRef.current = urlDepartVR;
      const invite = !!ensembleRef.current && !ensembleRef.current.guide;
      await lancerVisiteVR({
        panoramas: panoramasRef.current,
        // Invite d'une visite accompagnee : on entre dans la piece ou se trouve le guide.
        urlDepart: urlDepartVR,
        onChangementPiece: (url) => {
          urlVRRef.current = url;
          onChangerPanoramaRef.current(url);
        },
        // Visite verrouillee : l'invite ne change pas de piece lui-meme.
        verrou: () => inviteVerrouille(),
        // Invite : sa piece et son regard partent vers le guide.
        onRegard: (url, yaw, pitch) => {
          const lien = ensembleRef.current;
          if (lien && !lien.guide) lien.envoyerPosition({ url, yaw, pitch, casque: true });
        },
        fleche: () => {
          const f = flecheRef.current;
          return f && Date.now() - f.recu < DUREE_FLECHE_360 ? f : null;
        },
        question: invite
          ? { basculer: () => ensembleRef.current?.basculerQuestion(), actif: () => !!ensembleRef.current?.questionActive() }
          : undefined,
        t: tRef.current,
        masquerMedias: optionsRef.current.masquerMedias,
        // Visite accompagnee (invite) : le casque suit les changements de piece du guide.
        pilote: (allerA) => {
          piloteVRRef.current = allerA;
        },
        // Video du guide : la meme silhouette, debout dans la piece du casque.
        videoGuide: (url) => {
          const s = silhouetteRef.current;
          const info = videoGuideRef.current;
          if (!s || !info) return null;
          // Le client n'est pas dans la piece du guide : on ne le montre pas ici.
          const urlGuide = derniereVueGuideRef.current?.url;
          if (!info.moi && urlGuide && urlGuide !== url) return null;
          const place = info.places[url];
          return { video: s.video, yaw: place === undefined ? null : place, nom: info.nom };
        },
      });
    } catch (err) {
      alert(tRef.current("visite_vr_erreur") + (err instanceof Error ? err.message : String(err)));
    }
    enVRRef.current = false;
    setEnVR(false);
  }

  // Visite en plein ecran : on bloque le defilement de la page derriere (Navbar/Footer),
  // sinon un glissement du doigt fait scroller la page au lieu de tourner la vue.
  useEffect(() => {
    const overflowAvant = document.body.style.overflow;
    const overscrollAvant = document.documentElement.style.overscrollBehavior;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overscrollBehavior = "none";
    return () => {
      document.body.style.overflow = overflowAvant;
      document.documentElement.style.overscrollBehavior = overscrollAvant;
    };
  }, []);

  // Le viewer est cree une seule fois : changer de piece ne le detruit plus, ce qui
  // garde le gyroscope actif (et evite de redemander la permission sur iPhone).
  useEffect(() => {
    if (!containerRef.current) return;

    const viewer = new Viewer({
      container: containerRef.current,
      plugins: [
        [MarkersPlugin, { markers: construireMarqueurs(hotspotsRef.current, panoramas, tRef.current, optionsRef.current) }],
        [GyroscopePlugin, {}],
      ],
      navbar: ["zoom", "fullscreen"],
      defaultZoomLvl: 0,
    });
    viewerRef.current = viewer;
    // Image stereo : seule la moitie du haut est affichee hors casque (lib/panoramaStereo.ts).
    const urlDepart = urlAfficheeRef.current;
    sourceAffichage(urlDepart, panoramas.find((p) => p.url === urlDepart)?.stereo).then((source) => {
      if (viewerRef.current === viewer && urlAfficheeRef.current === urlDepart) {
        // Lien partage : on ouvre la visite dans la meme direction.
        const vueInitiale = vueDepuisAdresse();
        viewer.setPanorama(source, { transition: false, ...(vueInitiale ? { position: vueInitiale } : {}) }).catch(() => {});
      }
    });

    // Guide d'une visite accompagnee : chaque mouvement est envoye aux invites (8 fois par seconde au plus).
    let dernierEnvoi = 0;
    let envoiPrevu: ReturnType<typeof setTimeout> | null = null;
    function signalerVue() {
      const lien = ensembleRef.current;
      if (!lien?.guide) return;
      const maintenant = Date.now();
      if (envoiPrevu) return;
      const attente = Math.max(0, 120 - (maintenant - dernierEnvoi));
      envoiPrevu = setTimeout(() => {
        envoiPrevu = null;
        dernierEnvoi = Date.now();
        const etat = etatActuelRef.current();
        if (etat) ensembleRef.current?.envoyerVue(etat);
      }, attente);
    }
    viewer.addEventListener("position-updated", signalerVue);
    viewer.addEventListener("zoom-updated", signalerVue);
    // Invite : son regard part vers le guide (3 fois par seconde au plus).
    let positionPrevue: ReturnType<typeof setTimeout> | null = null;
    viewer.addEventListener("position-updated", () => {
      if (positionPrevue || !ensembleRef.current || ensembleRef.current.guide) return;
      positionPrevue = setTimeout(() => {
        positionPrevue = null;
        envoyerMaPositionRef.current();
      }, 330);
    });
    // Guide : « Montrer un endroit », puis un toucher sur la photo pose la fleche.
    viewer.addEventListener("click", (e) => {
      if (!montrerRef.current || e.data.rightclick || !ensembleRef.current?.guide) return;
      ensembleRef.current.envoyerFleche({ url: urlAfficheeRef.current, yaw: e.data.yaw, pitch: e.data.pitch });
      montrerRef.current = false;
      setMontrer(false);
    });

    const markersPlugin = viewer.getPlugin(MarkersPlugin) as MarkersPlugin;
    // Bouton ✕ d'une video ou d'un hologramme : on le repere des que le doigt se pose, avant le
    // clic du marqueur (qui sinon ouvrirait le lien ou activerait le son).
    const fermesRef = { id: "" };
    function surFermer(e: Event) {
      const bouton = (e.target as HTMLElement | null)?.closest?.("[data-fermer]") as HTMLElement | null;
      if (!bouton) return;
      fermesRef.id = bouton.dataset.fermer || "";
      e.stopPropagation();
      e.preventDefault();
      if (e.type === "click" && fermesRef.id) {
        const id = fermesRef.id;
        setMasques((m) => new Set(m).add(id));
      }
    }
    containerRef.current.addEventListener("pointerdown", surFermer, true);
    containerRef.current.addEventListener("click", surFermer, true);

    // Metre : chaque toucher du sol pose un point.
    viewer.addEventListener("click", (e) => {
      if (metreRef.current === null || e.data.rightclick) return;
      const point = { yaw: e.data.yaw, pitch: e.data.pitch };
      if (!estAuSol(point)) {
        setAlerteSol(true);
        setTimeout(() => setAlerteSol(false), 2500);
        return;
      }
      setMetre((m) => (m === null ? m : [...m, point]));
    });

    markersPlugin.addEventListener("select-marker", (e) => {
      if (metreRef.current !== null) return;
      if (fermesRef.id) {
        const id = fermesRef.id;
        fermesRef.id = "";
        setMasques((m) => new Set(m).add(id));
        return;
      }
      const hotspot = hotspotsRef.current.find((h) => h.id === idRepere(e.marker.id));
      if (!hotspot) return;
      // Statistiques : clic sur un objet, une video, une publicite...
      const nomPiece = panoramasRef.current.find((p) => p.url === urlAfficheeRef.current)?.nom;
      const details = { piece: nomPiece, repere: hotspot.id, libelle: hotspot.label, annonceur: hotspot.annonceur };
      const evenementsClic: Partial<Record<string, "clic_objet" | "clic_hologramme" | "clic_video" | "clic_lien" | "lecture_youtube">> = {
        objet: "clic_objet",
        hologramme: "clic_hologramme",
        video: "clic_video",
        lien: "clic_lien",
        youtube: "lecture_youtube",
      };
      const evenementClic = evenementsClic[typeRepere(hotspot)];
      if (evenementClic) noterEvenement(bienRef.current, evenementClic, details);
      if (hotspot.annonceur) noterEvenement(bienRef.current, "clic_pub", details);
      switch (typeRepere(hotspot)) {
        case "piece":
          if (inviteVerrouilleRef.current()) {
            signalerVerrouRef.current();
            break;
          }
          if (hotspot.panoramaCible) onChangerPanoramaRef.current(hotspot.panoramaCible);
          break;
        case "deplacement":
          if (!hotspot.panoramaCible) break;
          if (inviteVerrouilleRef.current()) {
            signalerVerrouRef.current();
            break;
          }
          // On « marche » vers la fleche (zoom dans sa direction), puis la photo prise au point B apparait.
          avanceeRef.current = true;
          viewer
            .animate({ yaw: hotspot.yaw, pitch: Math.max(-0.35, Math.min(0.1, hotspot.pitch + 0.25)), zoom: 85, speed: 650 })
            .then(() => onChangerPanoramaRef.current(hotspot.panoramaCible))
            .catch(() => onChangerPanoramaRef.current(hotspot.panoramaCible));
          break;
        case "lien":
          ouvrirLien(hotspot.lienUrl || "");
          break;
        case "objet":
          setFiche(hotspot);
          break;
        case "hologramme":
          if (hotspot.lienUrl) ouvrirLien(hotspot.lienUrl);
          break;
        case "video":
          basculerSon(e.marker);
          break;
        case "youtube":
          setLecteur({ repere: hotspot, index: 0 });
          break;
      }
    });

    // Video : muette au depart (exigence des navigateurs), le son s'active au toucher.
    function basculerSon(marqueur: Marker) {
      let video: HTMLVideoElement | null = null;
      try {
        video = marqueur.video;
      } catch {
        video = null;
      }
      video = video || marqueur.domElement?.querySelector("video") || null;
      if (!video) return;
      video.muted = !video.muted;
      if (video.paused) video.play().catch(() => {});
      marqueur.domElement?.querySelector(".h360-ecran")?.classList.toggle("h360-ecran-sonore", !video.muted);
    }

    const gyroscopePlugin = viewer.getPlugin(GyroscopePlugin) as GyroscopePlugin;

    function relancerGyro() {
      if (gyroVouluRef.current && !gyroscopePlugin.isEnabled() && doigtsPosesRef.current.size === 0) {
        gyroscopePlugin.start().catch(() => {});
      }
    }

    gyroscopePlugin.addEventListener("gyroscope-updated", (e) => {
      setGyroActif(e.gyroscopeEnabled);
      if (!e.gyroscopeEnabled && gyroVouluRef.current) {
        setTimeout(relancerGyro, 400);
      }
    });

    // Suivi des doigts poses : le gyroscope reprend des que le dernier doigt se leve,
    // en gardant l'orientation choisie par le visiteur.
    const conteneur = containerRef.current;
    function doigtPose(e: PointerEvent) {
      doigtsPosesRef.current.add(e.pointerId);
      // Invite qui tourne lui-meme la vue : il ne suit plus le guide (bouton pour revenir).
      if (ensembleRef.current && !ensembleRef.current.guide && suivreGuideRef.current) {
        suivreGuideRef.current = false;
        setSuivreGuide(false);
      }
    }
    function doigtLeve(e: PointerEvent) {
      doigtsPosesRef.current.delete(e.pointerId);
      if (doigtsPosesRef.current.size === 0) setTimeout(relancerGyro, 150);
    }
    conteneur.addEventListener("pointerdown", doigtPose, true);
    window.addEventListener("pointerup", doigtLeve);
    window.addEventListener("pointercancel", doigtLeve);

    // iOS/Safari exige une permission explicite via un clic : on ne peut pas demarrer automatiquement
    permissionIOSRef.current =
      typeof (DeviceOrientationEvent as unknown as OrientationIOS) !== "undefined" &&
      typeof (DeviceOrientationEvent as unknown as OrientationIOS).requestPermission === "function";

    gyroscopePlugin.isSupported().then((supporte) => setGyroDisponible(supporte)).catch(() => {});

    if (!permissionIOSRef.current) {
      // Android et autres : demarrage automatique
      viewer.addEventListener("ready", () => {
        gyroVouluRef.current = true;
        gyroscopePlugin.start().catch(() => {});
      });
    }

    return () => {
      conteneur.removeEventListener("pointerdown", surFermer, true);
      conteneur.removeEventListener("click", surFermer, true);
      conteneur.removeEventListener("pointerdown", doigtPose, true);
      window.removeEventListener("pointerup", doigtLeve);
      window.removeEventListener("pointercancel", doigtLeve);
      viewer.destroy();
      viewerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Changement de piece : fondu vers la nouvelle photo, puis affichage de ses reperes.
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer) return;
    const markersPlugin = viewer.getPlugin(MarkersPlugin) as MarkersPlugin;

    if (panoramaUrl === urlAfficheeRef.current) {
      markersPlugin.setMarkers([
        ...construireMarqueurs(hotspots, panoramas, t, { masques, masquerMedias }),
        ...marqueursMetre(metre || [], panoramas.find((p) => p.url === panoramaUrl)?.hauteurCamera || HAUTEUR_CAMERA_DEFAUT, langue),
      ]);
      return;
    }

    urlAfficheeRef.current = panoramaUrl;
    setFiche(null);
    setLecteur(null);
    setVariante(null);
    varianteAfficheeRef.current = null;
    if (metreRef.current?.length) setMetre([]);
    markersPlugin.clearMarkers();
    const apresAvancee = avanceeRef.current;
    avanceeRef.current = false;
    sourceAffichage(panoramaUrl, panoramas.find((p) => p.url === panoramaUrl)?.stereo)
      .then((source) => {
        if (urlAfficheeRef.current !== panoramaUrl) return;
        // Apres un deplacement, on garde la direction du regard et on revient au zoom normal.
        return viewer.setPanorama(source, {
          transition: { speed: apresAvancee ? 600 : 900, rotation: false, effect: "fade" },
          ...(apresAvancee ? { zoom: 0, position: { yaw: viewer.getPosition().yaw, pitch: 0 } } : {}),
        });
      })
      .then(() => {
        if (urlAfficheeRef.current === panoramaUrl) {
          markersPlugin.setMarkers(construireMarqueurs(hotspotsRef.current, panoramas, tRef.current, optionsRef.current));
          // Invite d'une visite accompagnee : direction du guide dans la nouvelle piece.
          if (ensembleRef.current && !ensembleRef.current.guide) appliquerVueGuideRef.current(derniereVueGuideRef.current);
        }
      })
      .catch(() => {});
  }, [panoramaUrl, hotspots, panoramas, t, masques, masquerMedias, metre, langue]);

  // Guide : la piece et la variante sont envoyees aux invites des qu'elles changent.
  useEffect(() => {
    const lien = ensembleRef.current;
    if (!lien?.guide) return;
    const etat = etatActuelRef.current();
    if (etat) lien.envoyerVue({ ...etat, url: panoramaUrl, variante });
  }, [panoramaUrl, variante]);

  // Changement de variante : meme piece, memes reperes, autre photo (fondu sans rotation).
  useEffect(() => {
    const viewer = viewerRef.current;
    const piece = panoramas.find((p) => p.url === panoramaUrl);
    if (!viewer || !piece || variante === varianteAfficheeRef.current) return;
    varianteAfficheeRef.current = variante;
    const v = piece.variantes?.find((x) => x.id === variante);
    sourceAffichage(v ? v.url : piece.url, v ? v.stereo : piece.stereo)
      .then((source) => {
        if (varianteAfficheeRef.current !== variante) return;
        return viewer.setPanorama(source, { transition: { speed: 700, rotation: false, effect: "fade" }, showLoader: false });
      })
      .catch(() => {});
  }, [variante, panoramaUrl, panoramas]);

  function basculerMedias() {
    const valeur = !masquerMedias;
    setMasquerMedias(valeur);
    if (!valeur) setMasques(new Set());
    try {
      localStorage.setItem("h360-masquer-medias", valeur ? "1" : "0");
    } catch {
      // choix non memorise : sans consequence
    }
  }

  async function partagerVue() {
    const viewer = viewerRef.current;
    if (!viewer) return;
    noterEvenement(bien, "partage");
    const position = viewer.getPosition();
    const piece = panoramas.find((p) => p.url === urlAfficheeRef.current);
    const url = adresseVue(piece?.id, position.yaw, position.pitch);
    const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> };
    if (nav.share && /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent)) {
      try {
        await nav.share({ title: piece?.nom || "Horizon 360", text: t("visite_partage_texte"), url });
        return;
      } catch (err) {
        if ((err as Error).name === "AbortError") return;
      }
    }
    setPartage({ url, copie: false });
  }

  async function copierLien() {
    if (!partage) return;
    try {
      await navigator.clipboard.writeText(partage.url);
      setPartage({ ...partage, copie: true });
    } catch {
      prompt(t("visite_copier_lien"), partage.url);
    }
  }

  const pieceMetre = panoramas.find((p) => p.url === panoramaUrl);
  const hauteurCamera = pieceMetre?.hauteurCamera || HAUTEUR_CAMERA_DEFAUT;
  const totalMetre = (metre || []).reduce((total, p, i, liste) => (i === 0 ? 0 : total + distanceSol(liste[i - 1], p, hauteurCamera)), 0);

  const aDesMedias = panoramas.some((p) => p.hotspots.some(estMedia)) || hotspots.some(estMedia);

  function basculerGyroscope() {
    const viewer = viewerRef.current;
    if (!viewer) return;
    const gyroscopePlugin = viewer.getPlugin(GyroscopePlugin) as GyroscopePlugin;

    if (gyroscopePlugin.isEnabled()) {
      gyroVouluRef.current = false;
      gyroscopePlugin.stop();
      return;
    }

    if (permissionIOSRef.current) {
      (DeviceOrientationEvent as unknown as OrientationIOS)
        .requestPermission!()
        .then((reponse: string) => {
          if (reponse === "granted") {
            gyroVouluRef.current = true;
            gyroscopePlugin.start().catch(() => {});
          } else {
            alert(t("visite_gyro_refuse"));
          }
        })
        .catch(() => {
          alert(t("visite_gyro_impossible"));
        });
      return;
    }

    gyroVouluRef.current = true;
    gyroscopePlugin.start().catch(() => {});
  }

  const pieceActuelle = panoramas.find((p) => p.url === panoramaUrl);

  return (
    <div style={{ position: "relative", width: "100%", height: "100%" }}>
      <style>{STYLES_REPERES + STYLES}</style>
      <div ref={containerRef} style={{ width: "100%", height: "100%" }} />

      {pieceActuelle?.variantes && pieceActuelle.variantes.length > 0 && (
        <div className="h360-variantes">
          <div className="h360-variantes-boutons" role="group">
            {[{ id: null, nom: pieceActuelle.nomVue || t("visite_vue_principale") }, ...pieceActuelle.variantes].map((v) => (
              <button
                key={v.id || "principale"}
                type="button"
                onClick={() => setVariante(v.id)}
                aria-pressed={variante === v.id}
                className={"h360-variante" + (variante === v.id ? " h360-variante-active" : "")}
              >
                <Traduit texte={v.nom} />
              </button>
            ))}
          </div>
          {pieceActuelle.variantes.find((v) => v.id === variante)?.illustration && <span className="h360-illustration">{t("visite_illustration")}</span>}
        </div>
      )}

      {/* Haut de l'ecran : boutons a gauche, piece actuelle a droite (dessous sur telephone). */}
      <div className="h360-haut">
      <div className="h360-barre-haut">
        <Link href={adresseQuitter} onClick={quitterVisite} className="h360-bouton-quitter">
          {t("quitter_visite")}
        </Link>
        {vrPossible && (
          <button type="button" onClick={ouvrirVR} disabled={enVR} className="h360-bouton-vr">
            <span dangerouslySetInnerHTML={{ __html: svg("casque") }} />
            {enVR ? t("visite_vr_en_cours") : t("visite_voir_vr")}
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            if (metre === null) noterEvenement(bien, "metre");
            setMetre(metre === null ? [] : null);
          }}
          className={"h360-bouton-quitter h360-bouton-situer" + (metre !== null ? " h360-bouton-actif" : "")}
          aria-pressed={metre !== null}
          aria-label={t("visite_metre")}
        >
          <span dangerouslySetInnerHTML={{ __html: svg("regle") }} />
          <span className="h360-texte-large">{t("visite_metre")}</span>
        </button>
        {bien && (
          <button
            type="button"
            onClick={() => setGuideOuvert(!guideOuvert)}
            className={"h360-bouton-quitter h360-bouton-situer" + (guideOuvert ? " h360-bouton-actif" : "")}
            aria-pressed={guideOuvert}
            aria-label={t("guide_bouton")}
          >
            <span dangerouslySetInnerHTML={{ __html: svg("etincelles") }} />
            <span className="h360-texte-large">{t("guide_bouton")}</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => setDemandeEnsemble((n) => n + 1)}
          className="h360-bouton-quitter h360-bouton-situer"
          aria-label={peutGuider ? t("ensemble_bouton") : t("ensemble_bouton_visiteur")}
        >
          <span dangerouslySetInnerHTML={{ __html: svg("groupe") }} />
          <span className="h360-texte-large">{peutGuider ? t("ensemble_bouton") : t("ensemble_bouton_visiteur")}</span>
        </button>
        <button type="button" onClick={partagerVue} className="h360-bouton-quitter h360-bouton-situer" aria-label={t("visite_partager")}>
          <span dangerouslySetInnerHTML={{ __html: svg("partager") }} />
          <span className="h360-texte-large">{t("visite_partager")}</span>
        </button>
        {aDesMedias && (
          <button type="button" onClick={basculerMedias} className="h360-bouton-quitter" aria-pressed={masquerMedias}>
            {masquerMedias ? t("visite_afficher_medias") : t("visite_masquer_medias")}
          </button>
        )}
        {emplacement && (
          <button type="button" onClick={() => setEmplacementOuvert(true)} className="h360-bouton-quitter h360-bouton-situer">
            <span dangerouslySetInnerHTML={{ __html: svg("immeuble") }} />
            {t("visite_situer")}
          </button>
        )}
      </div>
        {pieceActuelle && (
          <div className="h360-piece-actuelle">
            <span className="h360-piece-actuelle-icone" dangerouslySetInnerHTML={{ __html: svg(iconePourPiece(pieceActuelle.nom)) }} />
            <span><Traduit texte={pieceActuelle.nom} /></span>
          </div>
        )}
      </div>

      {emplacement && emplacementOuvert && (
        <div className="h360-fenetre-emplacement" onClick={() => setEmplacementOuvert(false)}>
          <div className="h360-fenetre-contenu" onClick={(e) => e.stopPropagation()}>
            <div className="h360-fenetre-entete">
              <div>
                <p className="h360-fenetre-surtitre">{emplacement.nomImmeuble}</p>
                <p className="h360-fenetre-titre">{t("visite_emplacement")} « {emplacement.repere.libelle} »</p>
              </div>
              <button type="button" onClick={() => setEmplacementOuvert(false)} className="h360-bouton-quitter">
                {t("visite_revenir")}
              </button>
            </div>
            <VisionneuseMaquette3D
              url={emplacement.maquetteUrl}
              titre={emplacement.nomImmeuble}
              ouverteDirectement
              sectionsGuide={["maisons"]}
              reperes={[emplacement.repere]}
              repereActif={emplacement.repere.id}
              hauteur="min(70vh, 620px)"
            />
          </div>
        </div>
      )}

      {bien && <GuideIA bien={bien} piece={pieceActuelle?.nom} ouvert={guideOuvert} onFermer={() => setGuideOuvert(false)} />}

      <PanneauEnsemble
        demande={demandeEnsemble}
        onSession={changerSessionEnsemble}
        onVue={recevoirVueGuide}
        etatActuel={() => etatActuelRef.current()}
        suivre={suivreGuide}
        onSuivre={suivreDeNouveau}
        peutGuider={peutGuider}
        onVideoGuide={setVideoGuide}
        onMode={recevoirMode}
        onRassembler={recevoirRassembler}
        onFleche={recevoirFleche}
      />

      {messageVerrou && <p className="h360-ens-verrou">🔒 {t("ensemble_verrou_message")}</p>}
      {enSession && !enSession.guide && modeVisite === "verrou" && <p className="h360-ens-mode-invite">🔒 {t("ensemble_mode_invite_verrou")}</p>}

      {enSession?.guide && (
        <div className="h360-guide-barre">
          <div className="h360-guide-actions">
            <button type="button" onClick={() => ensembleRef.current?.rassembler(urlAfficheeRef.current)} className="h360-guide-action">
              {t("ensemble_rassembler")}
            </button>
            <button
              type="button"
              onClick={() => ensembleRef.current?.changerMode(modeVisite === "verrou" ? "libre" : "verrou")}
              className={"h360-guide-action" + (modeVisite === "verrou" ? " h360-guide-action-verrou" : "")}
            >
              {modeVisite === "verrou" ? t("ensemble_mode_verrou") : t("ensemble_mode_libre")}
            </button>
            <button type="button" onClick={basculerMontrer} className={"h360-guide-action" + (montrer ? " h360-guide-action-actif" : "")}>
              {montrer ? t("ensemble_montrer_actif") : t("ensemble_montrer")}
            </button>
          </div>
          {clients.length > 0 && (
            <div className="h360-guide-clients">
              {clients.map((c) => (
                <button key={c.id} type="button" onClick={() => voirCommeClient(c)} className={"h360-guide-client" + (c.question ? " h360-guide-client-question" : "")} title={t("ensemble_voir_client") + " " + c.nom}>
                  {c.casque ? "🥽" : "📱"} {c.nom}
                  {c.question ? " 🎙" : ""} · {panoramas.find((p) => p.url === c.url)?.nom || "?"} 👁
                </button>
              ))}
            </div>
          )}
          <div className="h360-guide-pieces">
            {panoramas.map((p) => {
              const ici = clients.filter((c) => c.url === p.url);
              return (
                <button
                  key={p.url}
                  type="button"
                  onClick={() => p.url !== panoramaUrl && onChangerPanoramaRef.current(p.url)}
                  className={"h360-guide-piece" + (p.url === panoramaUrl ? " h360-guide-piece-moi" : "") + (ici.length ? " h360-guide-piece-clients" : "")}
                >
                  <span className="h360-guide-piece-nom">{p.nom}</span>
                  {ici.length > 0 && <span className="h360-guide-piece-qui">{ici.map((c) => c.nom).join(", ")}</span>}
                </button>
              );
            })}
          </div>
        </div>
      )}
      {enSession?.guide &&
        regardsHors.map((r, i) => (
          <p key={r.id} className={"h360-regard-hors " + (r.cote < 0 ? "h360-regard-hors-gauche" : "h360-regard-hors-droite")} style={{ top: "calc(40% + " + i * 34 + "px)" }}>
            {r.cote < 0 ? "◀ " : ""}
            {r.nom} {t("ensemble_regarde_par_la")}
            {r.cote > 0 ? " ▶" : ""}
          </p>
        ))}

      {videoGuide && (
        <div
          ref={bulleGuideRef}
          className={"h360-guide-bulle" + (enSession?.guide ? " h360-guide-bulle-haut" : "")}
          style={{ display: guideEnBulle ? "block" : "none" }}
          aria-label={videoGuide.moi ? t("ensemble_video_vous") : t("ensemble_video_guide")}
        />
      )}
      {videoGuide && guideEnBulle && (
        <p className={"h360-guide-bulle-nom" + (enSession?.guide ? " h360-guide-bulle-nom-haut" : "")}>
          {videoGuide.moi
            ? t("ensemble_video_vous")
            : guideAilleurs !== null
              ? (videoGuide.nom || t("ensemble_video_guide")) + " · " + t("ensemble_guide_ailleurs") + " " + guideAilleurs
              : videoGuide.nom || t("ensemble_video_guide")}
        </p>
      )}
      {videoGuide && sonGuideBloque && (
        <button type="button" onClick={entendreGuide} className="h360-guide-son">
          {t("ensemble_video_son")}
        </button>
      )}

      {partage && (
        <div className="h360-fenetre-emplacement" onClick={() => setPartage(null)}>
          <div className="h360-partage" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={t("visite_partager")}>
            <p className="h360-fiche-titre">{t("visite_partager")}</p>
            <p className="h360-partage-url">{partage.url}</p>
            <div className="h360-partage-boutons">
              <a
                href={"https://wa.me/?text=" + encodeURIComponent(t("visite_partage_texte") + " " + partage.url)}
                target="_blank"
                rel="noopener noreferrer"
                className="h360-partage-whatsapp"
              >
                WhatsApp
              </a>
              <button type="button" onClick={copierLien} className="h360-fiche-lien">
                {partage.copie ? t("visite_lien_copie") : t("visite_copier_lien")}
              </button>
              <button type="button" onClick={() => setPartage(null)} className="h360-bouton-quitter">
                {t("visite_fermer")}
              </button>
            </div>
          </div>
        </div>
      )}

      {metre !== null && (
        <div className="h360-metre-barre">
          <span className="h360-metre-info">
            {alerteSol
              ? t("visite_metre_sol")
              : metre.length < 2
                ? t("visite_metre_consigne")
                : t("visite_metre_total") + " : " + formaterMetres(totalMetre, langue, true)}
          </span>
          {metre.length > 0 && (
            <button type="button" onClick={() => setMetre([])} className="h360-metre-bouton">
              {t("visite_metre_effacer")}
            </button>
          )}
          <button type="button" onClick={() => setMetre(null)} className="h360-metre-bouton h360-metre-bouton-fort">
            {t("visite_metre_terminer")}
          </button>
          <span className="h360-metre-note">{t("visite_metre_estimation")}</span>
        </div>
      )}

      {lecteur &&
        (() => {
          const videos = videosDepuisLiens(lecteur.repere.liensVideo);
          const video = videos[lecteur.index];
          if (!video) return null;
          const aller = (pas: number) => setLecteur({ ...lecteur, index: (lecteur.index + pas + videos.length) % videos.length });
          return (
            <div className="h360-fenetre-emplacement" onClick={() => setLecteur(null)}>
              <div className="h360-lecteur" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={lecteur.repere.label || "Video"}>
                <div className="h360-fenetre-entete">
                  <p className="h360-fiche-titre">
                    <Traduit texte={lecteur.repere.label} />
                    {videos.length > 1 && <span className="h360-lecteur-compteur"> {lecteur.index + 1} / {videos.length}</span>}
                  </p>
                  <button type="button" onClick={() => setLecteur(null)} className="h360-bouton-quitter">
                    {t("visite_fermer")}
                  </button>
                </div>
                <div className="h360-lecteur-cadre">
                  <iframe
                    key={video.fournisseur + video.id}
                    src={adresseLecteur(video)}
                    title={lecteur.repere.label || "Video"}
                    allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                    allowFullScreen
                  />
                </div>
                {videos.length > 1 && (
                  <div className="h360-lecteur-fleches">
                    <button type="button" onClick={() => aller(-1)} className="h360-metre-bouton" aria-label={t("visite_video_precedente")}>
                      ◀ {t("visite_video_precedente")}
                    </button>
                    <button type="button" onClick={() => aller(1)} className="h360-metre-bouton h360-metre-bouton-fort" aria-label={t("visite_video_suivante")}>
                      {t("visite_video_suivante")} ▶
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })()}

      {fiche && (
        <div className="h360-fiche" role="dialog" aria-label={fiche.label}>
          <button type="button" onClick={() => setFiche(null)} className="h360-fiche-fermer" aria-label={t("visite_fermer")}>
            ×
          </button>
          {fiche.imageUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={fiche.imageUrl} alt={fiche.label} className="h360-fiche-photo" />
          )}
          <div className="h360-fiche-corps">
            <p className="h360-fiche-titre"><Traduit texte={fiche.label} /></p>
            {fiche.annonceur && (
              <p className="h360-fiche-annonceur">
                <span className="h360-pub">{t("visite_publicite")}</span> {t("visite_propose_par")} <strong>{fiche.annonceur}</strong>
              </p>
            )}
            {(fiche.marque || fiche.provenance) && (
              <dl className="h360-fiche-infos">
                {fiche.marque && (
                  <div>
                    <dt>{t("visite_marque")}</dt>
                    <dd>{fiche.marque}</dd>
                  </div>
                )}
                {fiche.provenance && (
                  <div>
                    <dt>{t("visite_provenance")}</dt>
                    <dd><Traduit texte={fiche.provenance} /></dd>
                  </div>
                )}
              </dl>
            )}
            {fiche.description && <p className="h360-fiche-texte"><Traduit texte={fiche.description} /></p>}
            {fiche.lienUrl && (
              <button
                type="button"
                onClick={() => {
                  if (fiche.annonceur) noterEvenement(bien, "clic_pub", { repere: fiche.id, libelle: fiche.label, annonceur: fiche.annonceur });
                  ouvrirLien(fiche.lienUrl || "");
                }}
                className="h360-fiche-lien"
              >
                {fiche.bouton === "acheter"
                  ? t("visite_bouton_acheter")
                  : fiche.bouton === "offre"
                    ? t("visite_bouton_offre")
                    : fiche.bouton === "reserver"
                      ? t("visite_bouton_reserver")
                      : t("visite_voir_lien")}{" "}
                →
              </button>
            )}
          </div>
        </div>
      )}

      {gyroDisponible && (
        <button
          type="button"
          onClick={basculerGyroscope}
          className={"h360-bouton-gyro" + (gyroActif ? " h360-bouton-gyro-actif" : "")}
          aria-pressed={gyroActif}
        >
          <span dangerouslySetInnerHTML={{ __html: svg("gyroscope") }} />
          {gyroActif ? t("visite_gyro_actif") : t("visite_gyro_activer")}
        </button>
      )}
    </div>
  );
}

const STYLES = `
.h360-guide-barre {
  position: absolute; left: 8px; right: 8px; bottom: calc(52px + env(safe-area-inset-bottom)); z-index: 25;
  display: flex; flex-direction: column; gap: 6px; pointer-events: none;
}
.h360-guide-barre > * { pointer-events: auto; }
.h360-guide-actions, .h360-guide-clients, .h360-guide-pieces { display: flex; gap: 6px; overflow-x: auto; padding-bottom: 2px; }
.h360-guide-action, .h360-guide-client {
  flex: none; padding: 7px 12px; border-radius: 999px; background: rgba(15, 23, 42, .88); color: #fff;
  border: 1px solid rgba(255, 255, 255, .2); font-size: 13px; font-weight: 700; cursor: pointer; white-space: nowrap;
}
.h360-guide-action:hover, .h360-guide-client:hover { background: rgba(30, 41, 59, .95); }
.h360-guide-action-verrou { background: #fde047; color: #0f172a; border-color: #fde047; }
.h360-guide-action-verrou:hover { background: #facc15; }
.h360-guide-action-actif { background: #f59e0b; color: #0f172a; border-color: #f59e0b; }
.h360-guide-client { font-weight: 600; font-size: 12px; }
.h360-guide-client-question { background: #dc2626; border-color: #fecaca; }
.h360-guide-piece {
  flex: none; min-width: 96px; max-width: 160px; padding: 8px 10px; border-radius: 10px; text-align: left;
  background: rgba(15, 23, 42, .82); color: #fff; border: 2px solid rgba(255, 255, 255, .18); cursor: pointer;
}
.h360-guide-piece-moi { border-color: #fff; background: rgba(30, 64, 175, .9); }
.h360-guide-piece-clients { border-color: #ef4444; box-shadow: 0 0 0 2px rgba(239, 68, 68, .45); }
.h360-guide-piece-nom { display: block; font-size: 13px; font-weight: 700; color: #fff; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.h360-guide-piece-qui { display: block; margin-top: 2px; font-size: 11px; color: #fecaca; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.h360-regard-client { display: flex; align-items: center; gap: 4px; pointer-events: none; }
.h360-regard-rond { width: 26px; height: 26px; border-radius: 999px; border: 3px solid #ef4444; box-shadow: 0 0 0 3px rgba(255, 255, 255, .6); }
.h360-regard-nom { padding: 1px 8px; border-radius: 999px; background: #ef4444; color: #fff; font-size: 12px; font-weight: 700; white-space: nowrap; }
.h360-regard-hors {
  position: absolute; z-index: 25; padding: 6px 12px; border-radius: 999px; background: #ef4444; color: #fff;
  font-size: 13px; font-weight: 700; pointer-events: none; box-shadow: 0 6px 18px rgba(0, 0, 0, .35);
}
.h360-regard-hors-gauche { left: 10px; }
.h360-regard-hors-droite { right: 10px; }
.h360-fleche360 { display: flex; flex-direction: column; align-items: center; pointer-events: none; animation: h360-rebond 0.9s ease-in-out infinite; }
.h360-fleche360-nom { padding: 2px 10px; border-radius: 999px; background: #f59e0b; color: #0f172a; font-size: 12px; font-weight: 700; white-space: nowrap; }
.h360-fleche360-pointe { font-size: 34px; line-height: 1; color: #f59e0b; text-shadow: 0 2px 6px rgba(0, 0, 0, .6); }
@keyframes h360-rebond { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-10px); } }
.h360-ens-verrou, .h360-ens-mode-invite {
  position: absolute; left: 50%; transform: translateX(-50%); z-index: 27; padding: 8px 16px; border-radius: 999px;
  background: rgba(15, 23, 42, .92); color: #fde047; font-size: 13px; font-weight: 700; white-space: nowrap; pointer-events: none;
}
.h360-ens-verrou { top: 45%; }
.h360-ens-mode-invite { bottom: calc(56px + env(safe-area-inset-bottom)); font-size: 12px; background: rgba(15, 23, 42, .75); }
.h360-guide-bulle-haut { bottom: calc(210px + env(safe-area-inset-bottom)); }
.h360-guide-bulle-nom-haut { bottom: calc(186px + env(safe-area-inset-bottom)); }
.h360-guide-bulle {
  position: absolute; left: 16px; bottom: calc(84px + env(safe-area-inset-bottom)); z-index: 24;
  height: min(34vh, 300px); aspect-ratio: 9 / 16; pointer-events: none;
  filter: drop-shadow(0 6px 18px rgba(0, 0, 0, .45));
}
.h360-guide-bulle-nom {
  position: absolute; left: 16px; bottom: calc(60px + env(safe-area-inset-bottom)); z-index: 24;
  padding: 2px 10px; border-radius: 999px; background: rgba(15, 23, 42, .85); color: #fde047; font-size: 12px; font-weight: 700;
}
.h360-guide-son {
  position: absolute; left: 50%; top: calc(70px + env(safe-area-inset-top)); z-index: 27; transform: translateX(-50%);
  padding: 10px 18px; border-radius: 999px; background: #fde047; color: #0f172a; font-size: 14px; font-weight: 700; cursor: pointer;
  box-shadow: 0 10px 30px rgba(0, 0, 0, .4);
}
.h360-haut {
  position: absolute;
  top: max(16px, env(safe-area-inset-top));
  left: 16px;
  right: 16px;
  z-index: 20;
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  pointer-events: none;
}
.h360-haut .h360-barre-haut > * { pointer-events: auto; }
.h360-piece-actuelle {
  flex: 0 1 auto;
  min-width: 0;
  max-width: 40%;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 16px;
  border-radius: 999px;
  background: rgba(15, 23, 42, .5);
  border: 1px solid rgba(255, 255, 255, .18);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  color: #fff;
  font-size: 14px;
  font-weight: 600;
  pointer-events: none;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.h360-piece-actuelle-icone svg { display: block; width: 18px; height: 18px; }
.h360-bouton-gyro {
  position: absolute;
  right: 16px;
  bottom: calc(64px + env(safe-area-inset-bottom));
  z-index: 10;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 16px;
  border-radius: 999px;
  background: rgba(15, 23, 42, .55);
  border: 1px solid rgba(255, 255, 255, .22);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  color: #fff;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  box-shadow: 0 6px 18px rgba(0, 0, 0, .3);
}
.h360-bouton-gyro svg { width: 16px; height: 16px; }
.h360-bouton-gyro-actif {
  background: rgba(255, 255, 255, .92);
  color: #0f172a;
}
.h360-barre-haut {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}
.h360-bouton-quitter {
  padding: 8px 16px;
  border-radius: 999px;
  background: rgba(15, 23, 42, .5);
  border: 1px solid rgba(255, 255, 255, .2);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  color: #fff;
  font-size: 14px;
  font-weight: 600;
}
.h360-bouton-quitter:hover { background: rgba(15, 23, 42, .7); }
.h360-bouton-situer { display: flex; align-items: center; gap: 8px; cursor: pointer; }
.h360-bouton-situer svg { width: 18px; height: 18px; }
.h360-fenetre-emplacement {
  position: absolute;
  inset: 0;
  z-index: 40;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  background: rgba(2, 6, 23, .7);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
}
.h360-fenetre-contenu {
  width: min(960px, 100%);
  padding: 16px;
  border-radius: 18px;
  background: #0f172a;
  border: 1px solid rgba(255, 255, 255, .15);
  box-shadow: 0 20px 60px rgba(0, 0, 0, .5);
  color: #fff;
}
.h360-fenetre-entete { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; }
.h360-fenetre-surtitre { font-size: 12px; letter-spacing: .15em; text-transform: uppercase; color: #93c5fd; }
.h360-fenetre-titre { font-size: 18px; font-weight: 700; }
.h360-bouton-vr {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 18px;
  border-radius: 999px;
  background: #2563eb;
  border: 1px solid rgba(255, 255, 255, .35);
  color: #fff;
  font-size: 16px;
  font-weight: 700;
  cursor: pointer;
  box-shadow: 0 8px 24px rgba(37, 99, 235, .45);
}
.h360-bouton-vr:disabled { opacity: .7; cursor: default; }
.h360-bouton-vr svg { width: 22px; height: 22px; }
.h360-fiche {
  position: absolute;
  left: 50%;
  bottom: calc(72px + env(safe-area-inset-bottom));
  z-index: 30;
  transform: translateX(-50%);
  display: flex;
  width: min(560px, calc(100% - 32px));
  max-height: min(60vh, 420px);
  overflow: hidden;
  border-radius: 18px;
  background: rgba(15, 23, 42, .88);
  border: 1px solid rgba(255, 255, 255, .2);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  box-shadow: 0 20px 50px rgba(0, 0, 0, .5);
  color: #fff;
  font-family: var(--font-geist-sans), system-ui, sans-serif;
}
.h360-fiche-photo { width: 40%; max-width: 220px; object-fit: cover; background: #fff; }
.h360-fiche-corps { flex: 1; padding: 16px 44px 16px 18px; overflow-y: auto; }
.h360-fiche-titre { font-size: 18px; font-weight: 700; color: #fff; }
.h360-fiche-annonceur { margin-top: 4px; font-size: 12px; color: rgba(255, 255, 255, .8); }
.h360-fiche-annonceur strong { color: #fff; }
.h360-fiche-infos { display: flex; flex-wrap: wrap; gap: 6px 18px; margin-top: 8px; font-size: 13px; }
.h360-fiche-infos dt { font-size: 10px; letter-spacing: .14em; text-transform: uppercase; color: rgba(255, 255, 255, .65); }
.h360-fiche-infos dd { font-weight: 600; color: #fff; }
.h360-fiche-texte { margin-top: 10px; font-size: 14px; line-height: 1.5; color: rgba(255, 255, 255, .9); white-space: pre-line; }
.h360-fiche-lien { margin-top: 12px; padding: 7px 14px; border-radius: 999px; background: #fff; color: #0f172a; font-size: 13px; font-weight: 700; cursor: pointer; }
.h360-fiche-fermer {
  position: absolute; top: 8px; right: 8px; width: 32px; height: 32px; border-radius: 999px;
  background: rgba(255, 255, 255, .15); color: #fff; font-size: 20px; line-height: 1; cursor: pointer;
}
@media (max-width: 640px) {
  .h360-texte-large { display: none; }
  /* Telephone : la piece actuelle passe sous les boutons, au lieu de se glisser entre eux. */
  .h360-haut { flex-direction: column; align-items: flex-start; gap: 8px; }
  .h360-barre-haut { gap: 6px; }
  .h360-barre-haut .h360-bouton-quitter { padding: 8px 12px; }
  .h360-piece-actuelle { max-width: 100%; padding: 6px 14px; font-size: 13px; }
}
.h360-bouton-actif { background: #fde047 !important; color: #0f172a !important; }
.h360-metre-barre {
  position: absolute; left: 50%; bottom: calc(72px + env(safe-area-inset-bottom)); z-index: 25; transform: translateX(-50%);
  display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 8px 10px;
  width: max-content; max-width: calc(100% - 32px); padding: 10px 14px; border-radius: 16px;
  background: rgba(2, 6, 23, .85); border: 1px solid rgba(56, 189, 248, .7); color: #fff; box-shadow: 0 0 18px rgba(56, 189, 248, .35);
  backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px);
  font-family: var(--font-geist-sans), system-ui, sans-serif;
}
.h360-metre-info { font-size: 15px; font-weight: 700; color: #fff; }
.h360-metre-bouton { padding: 6px 14px; border-radius: 999px; background: rgba(255, 255, 255, .15); color: #fff; font-size: 13px; font-weight: 600; cursor: pointer; }
.h360-metre-bouton:hover { background: rgba(255, 255, 255, .3); }
.h360-metre-bouton-fort { background: #38bdf8; color: #082f49; box-shadow: 0 0 12px rgba(56, 189, 248, .6); }
.h360-metre-bouton-fort:hover { background: #7dd3fc; }
.h360-metre-note { flex-basis: 100%; text-align: center; font-size: 11px; color: rgba(255, 255, 255, .65); }
.h360-variantes {
  position: absolute; left: 16px; bottom: calc(64px + env(safe-area-inset-bottom)); z-index: 15;
  display: flex; flex-direction: column; align-items: flex-start; gap: 6px; max-width: calc(100% - 32px);
  font-family: var(--font-geist-sans), system-ui, sans-serif;
}
.h360-variantes-boutons {
  display: flex; flex-wrap: wrap; gap: 4px; padding: 4px; border-radius: 999px;
  background: rgba(15, 23, 42, .6); border: 1px solid rgba(255, 255, 255, .2);
  backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px);
}
.h360-variante { padding: 6px 14px; border-radius: 999px; background: transparent; color: #fff; font-size: 13px; font-weight: 600; cursor: pointer; }
.h360-variante:hover { background: rgba(255, 255, 255, .15); }
.h360-variante-active, .h360-variante-active:hover { background: #fff; color: #0f172a; }
.h360-illustration { padding: 3px 10px; border-radius: 999px; background: rgba(15, 23, 42, .75); color: #fff; font-size: 11px; font-weight: 600; }
.h360-lecteur {
  width: min(960px, 100%); padding: 14px; border-radius: 18px; background: #0f172a; color: #fff;
  border: 1px solid rgba(255, 255, 255, .15); box-shadow: 0 20px 60px rgba(0, 0, 0, .5);
  font-family: var(--font-geist-sans), system-ui, sans-serif;
}
.h360-lecteur-compteur { font-size: 14px; font-weight: 600; color: rgba(255, 255, 255, .7); }
.h360-lecteur-cadre { position: relative; width: min(100%, calc(70vh * 16 / 9)); margin: 12px auto 0; aspect-ratio: 16 / 9; border-radius: 12px; overflow: hidden; background: #000; }
.h360-lecteur-cadre iframe { position: absolute; inset: 0; width: 100%; height: 100%; border: 0; }
.h360-lecteur-fleches { display: flex; justify-content: center; gap: 10px; margin-top: 12px; }
.h360-partage {
  width: min(480px, 100%); padding: 20px; border-radius: 18px; background: #0f172a; color: #fff;
  border: 1px solid rgba(255, 255, 255, .15); box-shadow: 0 20px 60px rgba(0, 0, 0, .5);
  font-family: var(--font-geist-sans), system-ui, sans-serif;
}
.h360-partage-url {
  margin-top: 10px; padding: 8px 10px; border-radius: 10px; background: rgba(255, 255, 255, .08); color: rgba(255, 255, 255, .85);
  font-size: 12px; word-break: break-all;
}
.h360-partage-boutons { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin-top: 14px; }
.h360-partage-boutons .h360-fiche-lien { margin-top: 0; }
.h360-partage-whatsapp { padding: 7px 16px; border-radius: 999px; background: #15803d; color: #fff; font-size: 13px; font-weight: 700; }
.h360-partage-whatsapp:hover { background: #166534; }
.h360-fiche-fermer:hover { background: rgba(255, 255, 255, .3); }
@media (max-width: 520px) {
  .h360-fiche { flex-direction: column; }
  .h360-fiche-photo { width: 100%; max-width: none; max-height: 160px; }
}
`;
