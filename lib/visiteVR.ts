// Visite 360 dans un casque de realite virtuelle (Meta Quest, Pico...) via WebXR.
// Charge uniquement sur les appareils compatibles (voir VisiteVirtuelle).
//
// - Chaque piece est une sphere autour du visiteur. Image « stereo haut/bas » : l'oeil gauche
//   voit la moitie du haut, l'oeil droit celle du bas, d'ou le relief.
// - Echelle : une photo 360 classique (Insta360...) n'a pas de relief, les deux yeux voient donc
//   l'image a la distance de la sphere. Une grande sphere donne des pieces gigantesques : on la
//   place a une distance de piece (~3 m), reglable dans le casque (« Taille - / + »).
// - La sphere suit la position de la tete (seule la rotation compte, comme dans les lecteurs
//   360 professionnels) : pas de deformation quand on bouge un peu la tete.
// - Les reperes vers les autres pieces flottent devant les murs : on les vise avec la manette
//   (ou la main) et on appuie sur la gachette (ou on pince les doigts) pour changer de piece.
// - Fiches objets, hologrammes, videos (flottantes ou plaquees sur un mur) et mesures sont
//   aussi affiches. Les liens vers d'autres sites ne s'ouvrent pas dans le casque.
import * as THREE from "three";
import { Hotspot360, Panorama360 } from "@/types";
import { Traduire, centre, milieu, ordonnerCoins, typeRepere } from "./marqueurs360";
import { videosDepuisLiens, vignette } from "./videosEnLigne";
import { DETOURAGE_FRAGMENT } from "./detourageVert";

// Distance des murs pour une photo classique (metres) : valeur de depart, bornes du reglage.
const RAYON_MONO_DEFAUT = 1;
const RAYON_MONO_MIN = 0.6;
const RAYON_MONO_MAX = 15;
// Image stereo : le relief est deja dans l'image, la sphere peut etre lointaine.
const RAYON_STEREO = 20;
// Nouvelle cle : l'ancien reglage memorise (parfois agrandi par erreur avec « Taille + ») est oublie.
const CLE_REGLAGE = "h360_vr_rayon_v4";
// Hauteur des yeux dans le casque (metres) : le sol est place a cette distance sous le visiteur.
// Independante de la hauteur de l'appareil photo de chaque piece (qui sert au metre des visiteurs).
const HAUTEUR_YEUX_VR = 1.8;
const COULEUR_SURVOL = new THREE.Color("#93c5fd");
const BLANC = new THREE.Color(0xffffff);

interface OptionsVisiteVR {
  panoramas: Panorama360[];
  urlDepart: string;
  // Appelee a chaque changement de piece, pour retrouver la meme piece en sortant du casque.
  onChangementPiece: (url: string) => void;
  t: Traduire;
  // Videos et hologrammes masques par le visiteur dans la visite classique.
  masquerMedias?: boolean;
  // Visite accompagnee : recoit la fonction qui emmene le casque dans une piece choisie par le
  // guide (seulement la piece : la direction du regard reste libre, sinon mal au coeur).
  // Rappelee avec null a la sortie du casque.
  // regard null : le guide est dans une autre piece (pas de cercle « le guide regarde ici »).
  pilote?: (allerA: ((url: string, nomGuide?: string, regard?: { yaw: number; pitch: number } | null) => void) | null) => void;
  // Visite verrouillee par le guide : on ne change pas de piece soi-meme.
  verrou?: () => boolean;
  // Piece et direction du regard du visiteur (3 fois par seconde au plus), pour le guide.
  onRegard?: (url: string, yaw: number, pitch: number) => void;
  // Fleche posee par le guide (une a la fois).
  fleche?: () => { id: string; url: string; yaw: number; pitch: number; nom: string } | null;
  // Invite : poser une question a voix haute au guide.
  question?: { basculer: () => void; actif: () => boolean };
  // Video du guide en direct (fond vert efface) : sa video et sa place dans la piece (yaw), ou
  // null s'il n'a pas choisi de place ici (il se tient alors a cote de l'endroit qu'il regarde).
  videoGuide?: (url: string) => { video: HTMLVideoElement; yaw: number | null; nom?: string } | null;
}

// Direction d'un repere (yaw/pitch en radians, comme dans la visite classique) : yaw 0 = centre de l'image.
function direction(yaw: number, pitch: number): THREE.Vector3 {
  return new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
}

// Sphere de rayon 1 vue de l'interieur (agrandie ensuite). moitie : "haut" / "bas" pour une image stereo.
function creerSphere(moitie: "haut" | "bas" | null): THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial> {
  const geometrie = new THREE.SphereGeometry(1, 96, 48);
  geometrie.scale(-1, 1, 1);
  if (moitie) {
    const uv = geometrie.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setY(i, moitie === "haut" ? 0.5 + uv.getY(i) * 0.5 : uv.getY(i) * 0.5);
  }
  const sphere = new THREE.Mesh(geometrie, new THREE.MeshBasicMaterial());
  sphere.rotation.y = -Math.PI / 2; // centre de l'image droit devant
  // Directions d'origine de chaque point (pour remodeler la sphere, voir formerPiece).
  sphere.userData.unite = Float32Array.from(geometrie.attributes.position.array as ArrayLike<number>);
  return sphere;
}

// Distance de la « surface » de la piece dans une direction : murs a `rayon`, et sol a la
// hauteur reelle de l'appareil photo sous les yeux. Sans ce sol, une photo classique montre le
// sol a plusieurs metres sous le visiteur : il se sent minuscule dans une maison geante.
// (Le haut de l'image reste a la distance des murs : pas de plafond, qui serait trop bas
// avec des murs proches, et faux a l'exterieur.)
function distanceSurface(y: number, rayon: number, hauteur: number): number {
  return y < -0.001 ? Math.min(rayon, hauteur / -y) : rayon;
}

// Photo classique : la sphere devient une piece (murs a `rayon`, sol plat a `hauteur` sous les yeux).
function formerPiece(sphere: THREE.Mesh, rayon: number, hauteur: number) {
  const unite = sphere.userData.unite as Float32Array;
  const position = sphere.geometry.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < position.count; i++) {
    const x = unite[i * 3];
    const y = unite[i * 3 + 1];
    const z = unite[i * 3 + 2];
    const d = distanceSurface(y, rayon, hauteur);
    position.setXYZ(i, x * d, y * d, z * d);
  }
  position.needsUpdate = true;
  sphere.geometry.computeBoundingSphere();
  sphere.scale.setScalar(1);
}

// Hologramme : halo bleu lumineux derriere l'image ou la video, et cadre bleu clair.
// L'image elle-meme est affichee normalement (legerement transparente) : en melange
// « additif », elle s'ajoutait au decor et devenait blanche, presque invisible, sur un fond clair.
function creerHaloHologramme(): THREE.Mesh {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const c = canvas.getContext("2d")!;
  const degrade = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  degrade.addColorStop(0, "rgba(56,189,248,0.55)");
  degrade.addColorStop(0.6, "rgba(56,189,248,0.18)");
  degrade.addColorStop(1, "rgba(56,189,248,0)");
  c.fillStyle = degrade;
  c.fillRect(0, 0, 128, 128);
  const halo = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  halo.position.z = -0.02;
  return halo;
}

function creerCadreHologramme(largeur: number, hauteur: number): THREE.LineSegments {
  const cadre = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.PlaneGeometry(largeur, hauteur)),
    new THREE.LineBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.9 })
  );
  cadre.position.z = 0.002;
  return cadre;
}

// Etiquette dessinee sur un canvas : « VERS » + nom de la piece (ou un simple texte).
export function creerEtiquette(titre: string, sousTitre: string, fond: string, encre = "#ffffff"): THREE.Sprite {
  const canvas = document.createElement("canvas");
  canvas.width = 640;
  canvas.height = 256;
  const c = canvas.getContext("2d")!;
  c.fillStyle = fond;
  c.strokeStyle = "rgba(255,255,255,0.7)";
  c.lineWidth = 6;
  c.beginPath();
  c.roundRect(8, 48, 624, 160, 80);
  c.fill();
  c.stroke();
  c.fillStyle = encre;
  c.textAlign = "center";
  if (sousTitre) {
    c.font = "600 34px system-ui, sans-serif";
    c.globalAlpha = 0.75;
    c.fillText(sousTitre.toUpperCase(), 320, 108);
    c.globalAlpha = 1;
    c.font = "700 58px system-ui, sans-serif";
    c.fillText(titre, 320, 172, 580);
  } else {
    c.font = "700 58px system-ui, sans-serif";
    c.fillText(titre, 320, 148, 580);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthTest: false, transparent: true }));
  sprite.renderOrder = 10;
  return sprite;
}

// Place une etiquette a une distance donnee, en gardant la meme taille apparente
// (largeur « angulaire » : 1/3 de la distance pour un repere, 1/4 pour un bouton).
function placer(sprite: THREE.Sprite, dir: THREE.Vector3, distance: number, largeurRelative: number) {
  sprite.position.copy(dir).multiplyScalar(distance);
  sprite.userData.largeur = distance * largeurRelative;
  sprite.scale.set(sprite.userData.largeur, sprite.userData.largeur * 0.4, 1);
}

function lireReglage(): number {
  try {
    const valeur = Number(localStorage.getItem(CLE_REGLAGE));
    if (valeur >= RAYON_MONO_MIN && valeur <= RAYON_MONO_MAX) return valeur;
  } catch {
    // stockage indisponible : valeur par defaut
  }
  return RAYON_MONO_DEFAUT;
}

export async function vrDisponible(): Promise<boolean> {
  try {
    return !!navigator.xr && (await navigator.xr.isSessionSupported("immersive-vr"));
  } catch {
    return false;
  }
}

// Ouvre la visite dans le casque. Doit etre appelee depuis un clic (exigence des navigateurs).
// La promesse se termine quand le visiteur quitte la VR.
export async function lancerVisiteVR({ panoramas, urlDepart, onChangementPiece, t, masquerMedias, pilote, videoGuide, verrou, onRegard, fleche, question }: OptionsVisiteVR): Promise<void> {
  if (!navigator.xr) throw new Error("Realite virtuelle non disponible sur cet appareil.");
  // Demandee en premier, tant que le clic du visiteur est encore « frais ».
  const session = await navigator.xr.requestSession("immersive-vr", { optionalFeatures: ["local-floor", "hand-tracking"] });

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(window.devicePixelRatio);
  renderer.xr.enabled = true;
  renderer.xr.setReferenceSpaceType("local");
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#0f172a");
  const camera = new THREE.PerspectiveCamera(75, 1, 0.05, 200);

  // Tout ce qui entoure le visiteur suit la position de sa tete (voir boucle d'affichage).
  const monde = new THREE.Group();
  scene.add(monde);

  // Image classique : une sphere vue par les deux yeux. Image stereo : une sphere par oeil
  // (calques 1 et 2, que three.js reserve a l'oeil gauche et a l'oeil droit).
  const sphereMono = creerSphere(null);
  const sphereGauche = creerSphere("haut");
  const sphereDroite = creerSphere("bas");
  sphereGauche.layers.set(1);
  sphereDroite.layers.set(2);
  sphereGauche.scale.setScalar(RAYON_STEREO);
  sphereDroite.scale.setScalar(RAYON_STEREO);
  monde.add(sphereMono, sphereGauche, sphereDroite);

  const reperes = new THREE.Group();
  monde.add(reperes);

  // Boutons, en regardant vers le bas : Taille -  |  Quitter la VR  |  Taille +
  const boutonQuitter = creerEtiquette(t("visite_vr_quitter"), "", "rgba(220,38,38,0.85)");
  const boutonPlusPetit = creerEtiquette(t("visite_vr_taille_moins"), "", "rgba(15,23,42,0.85)");
  const boutonPlusGrand = creerEtiquette(t("visite_vr_taille_plus"), "", "rgba(15,23,42,0.85)");
  boutonQuitter.userData.action = "quitter";
  boutonPlusPetit.userData.action = "plus_petit";
  boutonPlusGrand.userData.action = "plus_grand";
  // Variantes de la piece (jour/nuit, meuble/vide...) : un bouton au-dessus pour passer a la suivante.
  const boutonVariante = creerEtiquette("", "", "rgba(255,255,255,0.9)", "#0f172a");
  boutonVariante.userData.action = "variante";
  boutonVariante.visible = false;
  // Visite accompagnee : bouton pour poser une question a voix haute au guide.
  const boutonQuestion = creerEtiquette(t("visite_vr_question"), "", "rgba(22,163,74,0.9)");
  boutonQuestion.userData.action = "question";
  boutonQuestion.visible = !!question;
  let questionAffichee = false;
  function majBoutonQuestion() {
    const actif = !!question?.actif();
    if (actif === questionAffichee) return;
    questionAffichee = actif;
    const nouvelle = creerEtiquette(t(actif ? "visite_vr_question_fin" : "visite_vr_question"), "", actif ? "rgba(220,38,38,0.9)" : "rgba(22,163,74,0.9)");
    boutonQuestion.material.map?.dispose();
    boutonQuestion.material.map = nouvelle.material.map;
    boutonQuestion.material.needsUpdate = true;
    nouvelle.material.dispose();
  }
  const boutons = [boutonPlusPetit, boutonQuitter, boutonPlusGrand, boutonVariante, boutonQuestion];
  monde.add(...boutons);

  let rayonMono = lireReglage();
  let stereo = false;
  let pieceActuelle: Panorama360 | undefined;

  // Distance des reperes : un peu devant les murs (photo classique), ou a 3 m (stereo).
  function distanceReperes() {
    return stereo ? 3 : Math.max(0.8, rayonMono * 0.85);
  }

  function disposer() {
    const hauteur = HAUTEUR_YEUX_VR;
    formerPiece(sphereMono, rayonMono, hauteur);
    const d = distanceReperes();
    for (const objet of reperes.children) {
      if (objet.userData.disposer) objet.userData.disposer(d);
      else {
        // Repere vers le sol (ex. « avancer ») : juste au-dessus du sol, pas dessous.
        const dir = direction(objet.userData.yaw, objet.userData.pitch);
        const dSol = stereo ? d : Math.min(d, 0.9 * distanceSurface(dir.y, rayonMono, hauteur));
        placer(objet as THREE.Sprite, dir, dSol, 1 / 3);
      }
    }
    const dBoutons = Math.min(1.6, d);
    placer(boutonPlusPetit, direction(-0.42, -0.85), dBoutons, 1 / 4);
    placer(boutonQuitter, direction(0, -0.85), dBoutons, 1 / 4);
    placer(boutonPlusGrand, direction(0.42, -0.85), dBoutons, 1 / 4);
    placer(boutonVariante, direction(0, -0.6), dBoutons, 1 / 4);
    placer(boutonQuestion, direction(-0.42, -0.6), dBoutons, 1 / 4);
    // Le reglage de taille ne sert qu'aux photos classiques.
    boutonPlusPetit.visible = boutonPlusGrand.visible = !stereo;
    majBoutonsTaille();
  }

  // Les boutons Taille affichent la distance actuelle (pour verifier que le reglage s'applique).
  let distanceAffichee = "";
  function majBoutonsTaille() {
    const texte = t("visite_vr_distance") + " " + rayonMono.toFixed(1).replace(".", ",") + " m";
    if (texte === distanceAffichee) return;
    distanceAffichee = texte;
    for (const [bouton, titre] of [
      [boutonPlusPetit, t("visite_vr_taille_moins")],
      [boutonPlusGrand, t("visite_vr_taille_plus")],
    ] as const) {
      const nouvelle = creerEtiquette(titre, texte, "rgba(15,23,42,0.85)");
      bouton.material.map?.dispose();
      bouton.material.map = nouvelle.material.map;
      bouton.material.needsUpdate = true;
      nouvelle.material.dispose();
    }
  }

  function changerTaille(facteur: number) {
    rayonMono = Math.min(RAYON_MONO_MAX, Math.max(RAYON_MONO_MIN, rayonMono * facteur));
    try {
      localStorage.setItem(CLE_REGLAGE, String(rayonMono));
    } catch {
      // reglage non memorise : sans consequence
    }
    disposer();
  }

  const chargeur = new THREE.TextureLoader();
  chargeur.setCrossOrigin("anonymous");
  let textureActuelle: THREE.Texture | null = null;
  let chargementEnCours = "";

  const videos = new Set<HTMLVideoElement>();
  let fiche: THREE.Sprite | null = null;

  function libererObjet(objet: THREE.Object3D) {
    objet.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      const materiau = m.material as THREE.Material & { map?: THREE.Texture | null };
      materiau?.map?.dispose();
      materiau?.dispose?.();
    });
  }

  function viderReperes() {
    for (const v of videos) {
      v.pause();
      v.removeAttribute("src");
      v.load();
    }
    videos.clear();
    for (const ancien of [...reperes.children]) libererObjet(ancien);
    reperes.clear();
    fermerFiche();
  }

  function fermerFiche() {
    if (!fiche) return;
    monde.remove(fiche);
    libererObjet(fiche);
    fiche = null;
  }

  // Fiche d'un objet, dessinee sur un canvas : photo a gauche, textes a droite.
  function ouvrirFiche(h: Hotspot360) {
    fermerFiche();
    const canvas = document.createElement("canvas");
    canvas.width = 1024;
    canvas.height = 576;
    const c = canvas.getContext("2d")!;
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const dessiner = (image?: HTMLImageElement) => {
      c.clearRect(0, 0, 1024, 576);
      c.fillStyle = "rgba(15,23,42,0.92)";
      c.beginPath();
      c.roundRect(0, 0, 1024, 576, 40);
      c.fill();
      let x = 48;
      if (image) {
        const l = 400;
        const echelle = Math.max(l / image.width, 480 / image.height);
        c.save();
        c.beginPath();
        c.roundRect(48, 48, l, 480, 24);
        c.clip();
        c.drawImage(image, 48 + (l - image.width * echelle) / 2, 48 + (480 - image.height * echelle) / 2, image.width * echelle, image.height * echelle);
        c.restore();
        x = 48 + l + 40;
      }
      const largeur = 1024 - x - 48;
      let y = 110;
      c.fillStyle = "#ffffff";
      c.font = "700 50px system-ui, sans-serif";
      c.fillText(h.label, x, y, largeur);
      y += 64;
      for (const [titre, valeur] of [
        [t("visite_marque"), h.marque],
        [t("visite_provenance"), h.provenance],
      ]) {
        if (!valeur) continue;
        c.font = "600 24px system-ui, sans-serif";
        c.fillStyle = "rgba(255,255,255,0.65)";
        c.fillText(String(titre).toUpperCase(), x, y);
        c.font = "600 34px system-ui, sans-serif";
        c.fillStyle = "#ffffff";
        c.fillText(valeur, x, y + 40, largeur);
        y += 92;
      }
      c.font = "400 30px system-ui, sans-serif";
      c.fillStyle = "rgba(255,255,255,0.9)";
      let ligne = "";
      for (const mot of (h.description || "").split(/\s+/)) {
        if (y > 540) break;
        if (c.measureText(ligne + mot).width > largeur && ligne) {
          c.fillText(ligne, x, y);
          y += 40;
          ligne = "";
        }
        ligne += mot + " ";
      }
      if (ligne && y <= 540) c.fillText(ligne, x, y);
      texture.needsUpdate = true;
    };
    dessiner();
    if (h.imageUrl) {
      const image = new Image();
      image.crossOrigin = "anonymous";
      image.onload = () => dessiner(image);
      image.src = h.imageUrl;
    }
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthTest: false, transparent: true }));
    sprite.renderOrder = 20;
    sprite.userData.action = "fermer_fiche";
    const d = Math.min(1.4, distanceReperes() * 0.7);
    sprite.position.copy(direction(h.yaw, Math.max(-0.3, Math.min(0.3, h.pitch)))).multiplyScalar(d);
    sprite.scale.set(d * 0.75, d * 0.75 * (576 / 1024), 1);
    fiche = sprite;
    monde.add(sprite);
  }

  function creerVideo(url: string): HTMLVideoElement {
    const video = document.createElement("video");
    video.src = url;
    video.crossOrigin = "anonymous";
    video.loop = true;
    video.muted = true;
    video.playsInline = true;
    video.play().catch(() => {});
    videos.add(video);
    return video;
  }

  // Plan qui fait face au visiteur, dans la direction du repere.
  function planFace(objet: THREE.Object3D, yaw: number, pitch: number, d: number) {
    objet.position.copy(direction(yaw, pitch)).multiplyScalar(d);
    objet.lookAt(0, 0, 0);
  }

  function ajouterRepere(h: Hotspot360) {
    const type = typeRepere(h);
    if (masquerMedias && (type === "hologramme" || type === "video" || type === "youtube")) return;
    if (type === "piece" || type === "deplacement") {
      if (!h.panoramaCible) return;
      const cible = panoramas.find((p) => p.url === h.panoramaCible);
      const etiquette =
        type === "piece"
          ? creerEtiquette(cible?.nom || h.label, t("visite_vers"), "rgba(15,23,42,0.75)")
          : creerEtiquette(h.label || t("visite_avancer"), "↑", "rgba(255,255,255,0.88)", "#0f172a");
      etiquette.userData.cible = h.panoramaCible;
      etiquette.userData.yaw = h.yaw;
      etiquette.userData.pitch = h.pitch;
      reperes.add(etiquette);
    } else if (type === "objet") {
      const etiquette = creerEtiquette(h.label, "i", "rgba(255,255,255,0.88)", "#0f172a");
      etiquette.userData.yaw = h.yaw;
      etiquette.userData.pitch = h.pitch;
      etiquette.userData.fiche = h;
      reperes.add(etiquette);
    } else if (type === "hologramme" && h.imageUrl) {
      const groupe = new THREE.Group();
      const materiau = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.95, depthWrite: false, side: THREE.DoubleSide });
      const plan = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), materiau);
      chargeur.loadAsync(h.imageUrl).then((texture) => {
        texture.colorSpace = THREE.SRGBColorSpace;
        materiau.map = texture;
        materiau.needsUpdate = true;
        plan.userData.ratio = texture.image.height / texture.image.width;
        disposer();
      }).catch(() => {});
      // Halo lumineux derriere l'image.
      const halo = creerHaloHologramme();
      groupe.add(halo, plan);
      if (h.label) {
        const texte = creerEtiquette(h.label, "", "rgba(15,23,42,0.6)");
        groupe.add(texte);
        groupe.userData.texte = texte;
      }
      groupe.userData.flotte = true;
      groupe.userData.disposer = (d: number) => {
        const largeur = d * ((h.taille || 220) / 220) * 0.42;
        const hauteur = largeur * (plan.userData.ratio || 1);
        plan.scale.set(largeur, hauteur, 1);
        halo.scale.set(largeur * 1.6, hauteur * 1.6, 1);
        const texte = groupe.userData.texte as THREE.Sprite | undefined;
        if (texte) {
          texte.position.set(0, -hauteur / 2 - largeur * 0.12, 0.01);
          texte.scale.set(largeur * 0.8, largeur * 0.32, 1);
        }
        planFace(groupe, h.yaw, h.pitch, d * 0.95);
        groupe.userData.base = groupe.position.clone();
      };
      reperes.add(groupe);
    } else if (type === "video" && h.videoUrl) {
      const video = creerVideo(h.videoUrl);
      const texture = new THREE.VideoTexture(video);
      texture.colorSpace = THREE.SRGBColorSpace;
      const holo = h.styleVideo === "hologramme" && !(h.coins && h.coins.length === 4);
      const materiau = new THREE.MeshBasicMaterial(
        holo ? { map: texture, side: THREE.DoubleSide, transparent: true, opacity: 0.92, depthWrite: false } : { map: texture, side: THREE.DoubleSide }
      );
      let ecran: THREE.Mesh;
      if (h.coins && h.coins.length === 4) {
        const geometrie = new THREE.BufferGeometry();
        geometrie.setAttribute("uv", new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2));
        geometrie.setIndex([0, 3, 1, 1, 3, 2]);
        ecran = new THREE.Mesh(geometrie, materiau);
        ecran.userData.disposer = (d: number) => {
          const points = ordonnerCoins(h.coins!).flatMap((p) => direction(p.yaw, p.pitch).multiplyScalar(d * 0.97).toArray());
          geometrie.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
          geometrie.computeBoundingSphere();
        };
      } else {
        ecran = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.5625), materiau);
        if (holo) {
          // Effet hologramme : halo bleu derriere, cadre lumineux autour.
          const halo = creerHaloHologramme();
          halo.scale.set(1.5, 1.1, 1);
          ecran.add(halo, creerCadreHologramme(1, 0.5625));
        }
        ecran.userData.disposer = (d: number) => {
          const largeur = d * ((h.taille || 320) / 320) * 0.6;
          ecran.scale.set(largeur, largeur, 1);
          planFace(ecran, h.yaw, h.pitch, d * 0.95);
          ecran.userData.base = ecran.position.clone();
        };
        // Video hologramme : flotte comme les images hologrammes.
        ecran.userData.flotte = holo;
      }
      ecran.userData.video = video;
      reperes.add(ecran);
    } else if (type === "youtube" && h.coins && h.coins.length === 4) {
      // YouTube ne peut pas etre lu dans le casque : image d'apercu dans le rectangle + mention.
      const coins = h.coins;
      const videos = videosDepuisLiens(h.liensVideo);
      if (videos.length === 0) return;
      const geometrie = new THREE.BufferGeometry();
      geometrie.setAttribute("uv", new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2));
      geometrie.setIndex([0, 3, 1, 1, 3, 2]);
      const materiau = new THREE.MeshBasicMaterial({ color: 0x1e293b, side: THREE.DoubleSide });
      chargeur
        .loadAsync(vignette(videos[0]))
        .then((texture) => {
          texture.colorSpace = THREE.SRGBColorSpace;
          materiau.map = texture;
          materiau.color.set(0xffffff);
          materiau.needsUpdate = true;
        })
        .catch(() => {});
      const ecran = new THREE.Mesh(geometrie, materiau);
      const mention = creerEtiquette(t("visite_video_apres_vr"), "▶", "rgba(15,23,42,0.85)");
      ecran.add(mention);
      ecran.userData.disposer = (d: number) => {
        const points = ordonnerCoins(coins).flatMap((p) => direction(p.yaw, p.pitch).multiplyScalar(d * 0.97).toArray());
        geometrie.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
        geometrie.computeBoundingSphere();
        const c = centre(coins);
        placer(mention, direction(c.yaw, c.pitch), d * 0.9, 1 / 4);
      };
      reperes.add(ecran);
    } else if (type === "mesure" && h.fin) {
      // Trait « laser » bleu : coeur clair + halo lumineux (deux tubes), points lumineux aux bouts.
      const fin = h.fin;
      const ligne = new THREE.Group();
      const materiauHalo = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false });
      const coeur = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 12), new THREE.MeshBasicMaterial({ color: 0xe0f2fe, depthTest: false }));
      const halo = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 16), materiauHalo);
      coeur.renderOrder = 6;
      halo.renderOrder = 5;
      const bouts = [0, 1].map(() => {
        const b = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.9, depthTest: false }));
        b.renderOrder = 6;
        return b;
      });
      ligne.add(halo, coeur, ...bouts);
      const cote = creerEtiquette(h.label, "", "rgba(2,6,23,0.88)", "#7dd3fc");
      ligne.add(cote);
      const haut = new THREE.Vector3(0, 1, 0);
      ligne.userData.disposer = (d: number) => {
        const a = direction(h.yaw, h.pitch).multiplyScalar(d * 0.97);
        const b = direction(fin.yaw, fin.pitch).multiplyScalar(d * 0.97);
        const longueur = a.distanceTo(b);
        const milieuAB = a.clone().add(b).multiplyScalar(0.5);
        const axe = b.clone().sub(a).normalize();
        const epaisseur = d * 0.004;
        for (const [tube, rayon] of [[coeur, epaisseur], [halo, epaisseur * 4]] as const) {
          tube.position.copy(milieuAB);
          tube.quaternion.setFromUnitVectors(haut, axe);
          tube.scale.set(rayon, longueur, rayon);
        }
        bouts[0].position.copy(a);
        bouts[1].position.copy(b);
        for (const bout of bouts) bout.scale.setScalar(epaisseur * 3.5);
        const m = milieu({ yaw: h.yaw, pitch: h.pitch }, fin);
        placer(cote, direction(m.yaw, m.pitch), d * 0.95, 1 / 6);
      };
      reperes.add(ligne);
    }
  }

  let indexVariante = 0;

  function majBoutonVariante() {
    const variantes = pieceActuelle?.variantes || [];
    boutonVariante.visible = variantes.length > 0;
    if (!variantes.length || !pieceActuelle) return;
    const noms = [pieceActuelle.nomVue || t("visite_vue_principale"), ...variantes.map((v) => v.nom)];
    const suivant = noms[(indexVariante + 1) % noms.length];
    const nouvelle = creerEtiquette("⟳ " + suivant, noms[indexVariante], "rgba(255,255,255,0.9)", "#0f172a");
    boutonVariante.material.map?.dispose();
    boutonVariante.material.map = nouvelle.material.map;
    boutonVariante.material.needsUpdate = true;
    nouvelle.material.dispose();
  }

  async function changerVariante() {
    const piece = pieceActuelle;
    const variantes = piece?.variantes || [];
    if (!piece || !variantes.length) return;
    indexVariante = (indexVariante + 1) % (variantes.length + 1);
    const v = indexVariante > 0 ? variantes[indexVariante - 1] : null;
    const url = v ? v.url : piece.url;
    chargementEnCours = url;
    const texture = await chargeur.loadAsync(url);
    if (chargementEnCours !== url) {
      texture.dispose();
      return;
    }
    appliquerTexture(texture, v ? !!v.stereo : !!piece.stereo);
    majBoutonVariante();
    disposer();
  }

  function appliquerTexture(texture: THREE.Texture, estStereo: boolean) {
    stereo = estStereo;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
    sphereMono.material.map = stereo ? null : texture;
    sphereGauche.material.map = stereo ? texture : null;
    sphereDroite.material.map = stereo ? texture : null;
    for (const s of [sphereMono, sphereGauche, sphereDroite]) s.material.needsUpdate = true;
    sphereMono.visible = !stereo;
    sphereGauche.visible = stereo;
    sphereDroite.visible = stereo;
    textureActuelle?.dispose();
    textureActuelle = texture;
  }

  async function afficherPiece(url: string) {
    chargementEnCours = url;
    const texture = await chargeur.loadAsync(url);
    if (chargementEnCours !== url) {
      texture.dispose();
      return;
    }
    pieceActuelle = panoramas.find((p) => p.url === url);
    indexVariante = 0;
    appliquerTexture(texture, !!pieceActuelle?.stereo);
    majBoutonVariante();

    viderReperes();
    for (const hotspot of pieceActuelle?.hotspots || []) ajouterRepere(hotspot);
    disposer();
    onChangementPiece(url);
  }

  // Visite accompagnee : le guide change de piece -> le casque suit, avec un message devant les yeux.
  let messageGuide: THREE.Sprite | null = null;
  let finMessageGuide = 0;
  // Regard du guide : un cercle lumineux la ou il regarde, et une fleche en bas de la vue quand
  // il regarde ailleurs (on ne fait jamais tourner la tete du visiteur : ca donnerait la nausee).
  const regardGuide = creerEtiquette("◎", t("ensemble_vr_regard"), "rgba(14,165,233,0.85)");
  regardGuide.visible = false;
  monde.add(regardGuide);
  const flecheGuide = creerEtiquette("", t("ensemble_vr_regard"), "rgba(2,6,23,0.85)", "#7dd3fc");
  flecheGuide.visible = false;
  scene.add(flecheGuide);
  let regardCible: THREE.Vector3 | null = null;
  const regardActuel = new THREE.Vector3();
  let sensFleche = 0;
  function majFleche(sens: number) {
    if (sens === sensFleche) return;
    sensFleche = sens;
    const ancienne = flecheGuide.material.map;
    const nouvelle = creerEtiquette(sens < 0 ? "◀" : "▶", t("ensemble_vr_regard"), "rgba(2,6,23,0.85)", "#7dd3fc");
    flecheGuide.material.map = nouvelle.material.map;
    flecheGuide.material.needsUpdate = true;
    nouvelle.material.dispose();
    ancienne?.dispose();
  }
  const devantTete = new THREE.Vector3();
  const versGuide = new THREE.Vector3();
  function majRegardGuide(dt: number) {
    if (!regardCible) {
      regardGuide.visible = flecheGuide.visible = false;
      return;
    }
    const d = Math.min(1.4, distanceReperes() * 0.7);
    regardActuel.lerp(regardCible, Math.min(1, dt * 6)).normalize();
    placer(regardGuide, regardActuel, d, 1 / 8);
    regardGuide.visible = true;
    // Fleche : seulement si le guide regarde a plus de 35 degres du visiteur.
    const tete = renderer.xr.getCamera();
    tete.getWorldDirection(devantTete);
    versGuide.copy(regardActuel).applyQuaternion(monde.quaternion);
    const ecart = devantTete.angleTo(versGuide);
    if (ecart < 0.6) {
      flecheGuide.visible = false;
      return;
    }
    const croix = devantTete.x * versGuide.z - devantTete.z * versGuide.x;
    majFleche(croix > 0 ? 1 : -1);
    const bas = new THREE.Vector3(devantTete.x, 0, devantTete.z).normalize();
    flecheGuide.position.copy(tete.getWorldPosition(new THREE.Vector3())).addScaledVector(bas, 1).add(new THREE.Vector3(0, -0.35, 0));
    flecheGuide.scale.set(0.3, 0.12, 1);
    flecheGuide.visible = true;
  }

  // Silhouette du guide : un panneau video debout dans la piece, tourne vers le visiteur.
  const materiauGuide = new THREE.ShaderMaterial({
    uniforms: { map: { value: null } },
    vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: DETOURAGE_FRAGMENT,
    transparent: true,
    side: THREE.DoubleSide,
  });
  const silhouette = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), materiauGuide);
  silhouette.visible = false;
  monde.add(silhouette);
  let textureGuide: THREE.VideoTexture | null = null;
  let videoGuideActuelle: HTMLVideoElement | null = null;
  let placeAuto: { url: string; yaw: number } | null = null;
  function majVideoGuide() {
    const url = pieceActuelle?.url;
    const info = url && videoGuide ? videoGuide(url) : null;
    if (!url || !info || !info.video.videoWidth) {
      silhouette.visible = false;
      return;
    }
    if (info.video !== videoGuideActuelle) {
      textureGuide?.dispose();
      textureGuide = new THREE.VideoTexture(info.video);
      materiauGuide.uniforms.map.value = textureGuide;
      videoGuideActuelle = info.video;
    }
    let yaw = info.yaw;
    if (yaw === null) {
      // Pas de place choisie dans cette piece : a cote de l'endroit que le guide regarde.
      if (!placeAuto || placeAuto.url !== url) placeAuto = { url, yaw: (regardCible ? Math.atan2(regardCible.x, -regardCible.z) : 0) + 0.6 };
      yaw = placeAuto.yaw;
    }
    // Personne de 1,75 m a 2,2 m, vue depuis 1,6 m : memes proportions que dans la visite a l'ecran.
    const d = distanceReperes();
    const pieds = -d * (1.6 / 2.2);
    const tete = d * (0.15 / 2.2);
    const hauteur = tete - pieds;
    const x = Math.sin(yaw) * d;
    const z = -Math.cos(yaw) * d;
    silhouette.position.set(x, (tete + pieds) / 2, z);
    silhouette.rotation.set(0, Math.atan2(-x, -z), 0);
    silhouette.scale.set(hauteur * (info.video.videoWidth / info.video.videoHeight), hauteur, 1);
    silhouette.visible = true;
  }

  // Message court devant les yeux (ex. visite verrouillee).
  function montrerMessage(texte: string) {
    if (messageGuide) {
      monde.remove(messageGuide);
      libererObjet(messageGuide);
    }
    messageGuide = creerEtiquette(texte, "", "rgba(2,6,23,0.88)", "#fde047");
    const devant = new THREE.Vector3();
    renderer.xr.getCamera().getWorldDirection(devant);
    devant.applyQuaternion(monde.quaternion.clone().invert());
    devant.y = Math.max(-0.3, Math.min(0.3, devant.y));
    placer(messageGuide, devant.normalize(), 1.4, 1 / 3);
    monde.add(messageGuide);
    finMessageGuide = performance.now() + 2500;
  }

  // Fleche du guide : un repere ambre avec son nom, la ou il montre.
  let flecheVR: THREE.Sprite | null = null;
  let flecheVRId = "";
  function majFlecheVR() {
    const f = fleche?.() || null;
    const visible = !!f && f.url === pieceActuelle?.url;
    if (!visible || !f) {
      if (flecheVR) {
        monde.remove(flecheVR);
        libererObjet(flecheVR);
        flecheVR = null;
        flecheVRId = "";
      }
      return;
    }
    if (f.id !== flecheVRId) {
      if (flecheVR) {
        monde.remove(flecheVR);
        libererObjet(flecheVR);
      }
      flecheVR = creerEtiquette("▼", f.nom, "rgba(245,158,11,0.95)", "#0f172a");
      flecheVR.material.depthTest = false;
      flecheVR.renderOrder = 9;
      monde.add(flecheVR);
      flecheVRId = f.id;
    }
    const d = Math.min(1.4, distanceReperes() * 0.8);
    placer(flecheVR!, direction(f.yaw, f.pitch), d, 1 / 7);
    flecheVR!.position.y += Math.sin(performance.now() / 160) * 0.015;
  }

  // Regard du visiteur, envoye au guide.
  let dernierRegard = 0;
  const regardTete = new THREE.Vector3();
  function envoyerRegard() {
    if (!onRegard || !pieceActuelle) return;
    const maintenant = performance.now();
    if (maintenant - dernierRegard < 330) return;
    dernierRegard = maintenant;
    renderer.xr.getCamera().getWorldDirection(regardTete);
    regardTete.applyQuaternion(monde.quaternion.clone().invert()).normalize();
    onRegard(pieceActuelle.url, Math.atan2(regardTete.x, -regardTete.z), Math.asin(Math.max(-1, Math.min(1, regardTete.y))));
  }

  pilote?.((url, nomGuide, regard) => {
    if (regard === null) regardCible = null;
    if (regard && Number.isFinite(regard.yaw) && Number.isFinite(regard.pitch)) {
      const premier = !regardCible;
      regardCible = direction(regard.yaw, regard.pitch);
      if (premier) regardActuel.copy(regardCible);
    }
    if (url === pieceActuelle?.url || url === chargementEnCours || !panoramas.some((p) => p.url === url)) return;
    afficherPiece(url)
      .then(() => {
        if (messageGuide) {
          monde.remove(messageGuide);
          libererObjet(messageGuide);
        }
        const nom = panoramas.find((p) => p.url === url)?.nom || "";
        messageGuide = creerEtiquette(nom, (nomGuide ? nomGuide + " · " : "") + t("ensemble_vr_deplace"), "rgba(2,6,23,0.88)", "#7dd3fc");
        const devant = new THREE.Vector3();
        renderer.xr.getCamera().getWorldDirection(devant);
        devant.y = Math.max(-0.3, Math.min(0.3, devant.y));
        placer(messageGuide, devant.normalize(), 1.4, 1 / 3);
        monde.add(messageGuide);
        finMessageGuide = performance.now() + 3500;
      })
      .catch(() => {});
  });

  // Manettes (ou mains) : un rayon pour viser, la gachette (ou le pincement) pour choisir.
  const raycaster = new THREE.Raycaster();
  const manettes = [0, 1].map((i) => {
    const manette = renderer.xr.getController(i);
    const rayon = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1)]),
      new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6 })
    );
    rayon.scale.z = 5;
    manette.add(rayon);
    manette.addEventListener("select", () => {
      const vise = objetVise(manette);
      if (!vise) return;
      const action = vise.userData.action;
      if (action === "quitter") session.end();
      else if (action === "plus_petit") changerTaille(1 / 1.2);
      else if (action === "plus_grand") changerTaille(1.2);
      else if (action === "variante") changerVariante().catch(() => {});
      else if (action === "fermer_fiche") fermerFiche();
      else if (action === "question") {
        question?.basculer();
        setTimeout(majBoutonQuestion, 600);
      } else if (vise.userData.cible) {
        // Visite verrouillee : le guide garde le groupe dans sa piece.
        if (verrou?.()) montrerMessage(t("ensemble_vr_verrou"));
        else afficherPiece(vise.userData.cible).catch(() => {});
      }
      else if (vise.userData.fiche) ouvrirFiche(vise.userData.fiche);
      else if (vise.userData.video) {
        const video = vise.userData.video as HTMLVideoElement;
        video.muted = !video.muted;
        video.play().catch(() => {});
      }
    });
    scene.add(manette);
    return manette;
  });

  function cliquables(): THREE.Object3D[] {
    const liste: THREE.Object3D[] = reperes.children.filter((o) => o.userData.cible || o.userData.fiche || o.userData.video);
    if (fiche) liste.push(fiche);
    return [...liste, ...boutons.filter((b) => b.visible)];
  }

  function objetVise(manette: THREE.XRTargetRaySpace): THREE.Object3D | null {
    raycaster.setFromXRController(manette);
    raycaster.camera = renderer.xr.getCamera();
    const touches = raycaster.intersectObjects(cliquables(), false);
    return touches[0]?.object || null;
  }

  const positionTete = new THREE.Vector3();
  const horlogeRegard = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    // La piece reste centree sur la tete du visiteur.
    renderer.xr.getCamera().getWorldPosition(positionTete);
    monde.position.copy(positionTete);
    monde.updateMatrixWorld();
    majRegardGuide(horlogeRegard.getDelta());
    majVideoGuide();
    majFlecheVR();
    envoyerRegard();
    if (question) majBoutonQuestion();
    if (messageGuide && performance.now() > finMessageGuide) {
      monde.remove(messageGuide);
      libererObjet(messageGuide);
      messageGuide = null;
    }

    // Survol : l'etiquette visee grossit et se teinte.
    const vises = new Set(manettes.map((m) => objetVise(m)).filter(Boolean));
    for (const objet of cliquables()) {
      const survole = vises.has(objet);
      const materiau = (objet as THREE.Mesh).material as THREE.MeshBasicMaterial;
      materiau.color?.copy(survole ? COULEUR_SURVOL : BLANC);
      if (objet instanceof THREE.Sprite && objet.userData.largeur && objet !== fiche) {
        const largeur = objet.userData.largeur * (survole ? 1.15 : 1);
        objet.scale.set(largeur, largeur * 0.4, 1);
      }
    }
    // Hologrammes : flottent doucement.
    const temps = performance.now() / 1000;
    for (const objet of reperes.children) {
      if (objet.userData.flotte && objet.userData.base) {
        objet.position.copy(objet.userData.base);
        objet.position.y += Math.sin(temps * 1.6) * 0.03 * (objet.userData.base as THREE.Vector3).length();
      }
    }
    renderer.render(scene, camera);
  });

  await renderer.xr.setSession(session);
  disposer();
  afficherPiece(urlDepart).catch(() => {});

  await new Promise<void>((resolve) => session.addEventListener("end", () => resolve(), { once: true }));

  renderer.setAnimationLoop(null);
  pilote?.(null);
  (textureGuide as THREE.VideoTexture | null)?.dispose();
  viderReperes();
  (textureActuelle as THREE.Texture | null)?.dispose();
  scene.traverse((objet) => {
    const maillage = objet as THREE.Mesh;
    maillage.geometry?.dispose();
    const materiau = maillage.material as THREE.Material & { map?: THREE.Texture | null };
    materiau?.map?.dispose();
    materiau?.dispose?.();
  });
  renderer.dispose();
}
