// Maquette 3D en hologramme dans un casque (Meta Quest...) : realite mixte (« immersive-ar »),
// la vraie piece reste visible par les cameras du casque et la maquette flotte devant le
// visiteur, ramenee a une petite taille quelle que soit l'unite du fichier.
// Reserve aux casques (choix du proprietaire : pas de camera ouverte sur les telephones).
//
// Commandes :
// - garder la gachette appuyee (n'importe ou, hors boutons) et bouger la main : elle tourne
//   dans tous les sens (gauche/droite, haut/bas), comme avec le doigt sur un ecran ;
// - les DEUX gachettes appuyees, puis ecarter ou rapprocher
//   les mains : elle s'agrandit ou se reduit (comme pincer une photo sur un telephone) ;
// - boutons « Taille de depart » et Quitter, toujours devant le visiteur ;
// - bouton lateral (« grip ») maintenu : saisir la maquette pour la deplacer ;
// - joystick : gauche/droite pour tourner, haut/bas pour agrandir/reduire.
// Un agent peut aussi piloter la maquette a distance (lib/pilotageMaquette.ts) : elle suit
// alors ses gestes ; le visiteur reprend la main des qu'il la touche.

import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { creerEtiquette } from "./visiteVR";

import type { Traduire } from "./marqueurs360";
import type { PiloteHologramme } from "./pilotageMaquette";
import { placesAutourDeLaTable, type GroupeHolo } from "./groupeHologramme";
import type { VoixGroupe } from "./voixGroupe";
import { DUREE_FLECHE, nouvelleFleche, type Fleche } from "./flechesMaquette";

const TAILLE_DEPART = 0.6; // plus grande dimension de la maquette a l'ouverture (m)
const TAILLE_MIN = 0.1;
const TAILLE_MAX = 8; // au-dela, le visiteur se retrouve dans la maquette et ne la voit plus

// Session de l'hologramme en cours (pour la fermer quand le guide emmene le groupe ailleurs).
let sessionCourante: XRSession | null = null;
export function fermerHologrammeCasque(): Promise<void> {
  const s = sessionCourante;
  if (!s) return Promise.resolve();
  return new Promise((fin) => {
    s.addEventListener("end", () => fin(), { once: true });
    s.end().catch(() => fin());
    setTimeout(fin, 1500);
  });
}

// Casque de realite virtuelle / mixte avec realite mixte disponible.
export async function hologrammeCasqueDisponible(): Promise<boolean> {
  try {
    if (!/OculusBrowser|Quest|Pico|Wolvic/i.test(navigator.userAgent)) return false;
    return !!navigator.xr && (await navigator.xr.isSessionSupported("immersive-ar"));
  } catch {
    return false;
  }
}

// Doit etre appelee depuis un clic. Se termine quand le visiteur quitte l'hologramme.
// groupe : visite groupee (lib/groupeHologramme.ts) ; voix : micro du groupe (lib/voixGroupe.ts).
export async function lancerHologrammeCasque(
  url: string,
  t: Traduire,
  pilote?: PiloteHologramme,
  groupe?: GroupeHolo,
  voix?: VoixGroupe
): Promise<void> {
  if (!navigator.xr) throw new Error("WebXR indisponible");
  // Demandee en premier, tant que le clic est « frais ». Repere « local » : origine = tete
  // du visiteur a l'ouverture (pas besoin de connaitre le sol).
  const session = await navigator.xr.requestSession("immersive-ar", { optionalFeatures: ["hand-tracking"] });
  sessionCourante = session;
  session.addEventListener("end", () => {
    if (sessionCourante === session) sessionCourante = null;
  });

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(window.devicePixelRatio);
  renderer.setClearColor(0x000000, 0); // fond transparent : la piece reelle reste visible
  renderer.xr.enabled = true;
  renderer.xr.setReferenceSpaceType("local");
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.add(new THREE.HemisphereLight(0xffffff, 0x445566, 1.2));
  const soleil = new THREE.DirectionalLight(0xffffff, 1.5);
  soleil.position.set(1, 3, 2);
  scene.add(soleil);
  const camera = new THREE.PerspectiveCamera(70, 1, 0.02, 100);

  // Socle : la maquette est posee ici, 1,2 m devant le visiteur, a hauteur de table.
  const socle = new THREE.Group();
  socle.position.set(0, -0.55, -1.2);
  scene.add(socle);
  // Anneau lumineux bleu sous la maquette (effet hologramme).
  const anneau = new THREE.Mesh(
    new THREE.RingGeometry(0.98, 1, 96),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false })
  );
  const halo = new THREE.Mesh(
    new THREE.CircleGeometry(1, 96),
    new THREE.MeshBasicMaterial({ color: 0x0ea5e9, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false })
  );
  anneau.rotation.x = halo.rotation.x = -Math.PI / 2;
  const plateau = new THREE.Group();
  plateau.add(halo, anneau);
  socle.add(plateau);
  const pivot = new THREE.Group(); // tourne et change d'echelle
  socle.add(pivot);
  // Boussole autour de l'anneau (N, E, S, O) : elle tourne avec la maquette, donc « le cote
  // est » designe toujours le meme cote du batiment, pour chaque participant d'un groupe.
  const boussole = new THREE.Group();
  socle.add(boussole);
  const lettresBoussole: THREE.Sprite[] = (
    [
      ["maquette_boussole_n", 0, -1, "rgba(2,132,199,0.95)"],
      ["maquette_boussole_e", 1, 0, "rgba(2,6,23,0.8)"],
      ["maquette_boussole_s", 0, 1, "rgba(2,6,23,0.8)"],
      ["maquette_boussole_o", -1, 0, "rgba(2,6,23,0.8)"],
    ] as const
  ).map(([cle, x, z, fond]) => {
    const lettre = creerEtiquette(t(cle), "", fond, "#e0f2fe");
    lettre.userData.direction = new THREE.Vector3(x, 0.02, z);
    boussole.add(lettre);
    return lettre;
  });
  const devantMaquette = new THREE.Vector3();
  function majBoussole() {
    // Cap de la maquette : son « avant » ramene a l'horizontale.
    devantMaquette.set(0, 0, -1).applyQuaternion(pivot.quaternion);
    if (devantMaquette.x * devantMaquette.x + devantMaquette.z * devantMaquette.z > 0.01) {
      boussole.rotation.y = Math.atan2(-devantMaquette.x, -devantMaquette.z);
    }
    const r = Math.max(0.12, taille * 0.6) * 1.12;
    const l = Math.min(0.12, Math.max(0.05, r * 0.18));
    for (const lettre of lettresBoussole) {
      lettre.position.copy(lettre.userData.direction).multiplyScalar(r).setY(0.02);
      lettre.scale.set(l, l * 0.4, 1);
    }
  }

  // Messages et boutons, sous la maquette.
  let message: THREE.Sprite | null = creerEtiquette(t("maquette_casque_chargement"), "", "rgba(2,6,23,0.85)", "#7dd3fc");
  message.position.set(0, 0.35, 0);
  message.scale.set(0.5, 0.2, 1);
  socle.add(message);

  // Les boutons flottent devant le visiteur, un peu plus bas que ses yeux, et restent visibles
  // par-dessus la maquette meme quand elle est tres agrandie.
  const barre = new THREE.Group();
  scene.add(barre);
  const boutonDepart = creerEtiquette(t("maquette_casque_depart"), "", "rgba(2,132,199,0.9)");
  boutonDepart.userData.action = "depart";
  const boutonQuitter = creerEtiquette(t("visite_vr_quitter"), "", "rgba(220,38,38,0.85)");
  boutonQuitter.userData.action = "quitter";
  const boutons = [boutonDepart, boutonQuitter];
  // Visite groupee avec le son : ceux qui ont la parole coupent / rouvrent leur micro ;
  // les autres levent la main pour la demander a l'admin.
  const etatMicro = () => (!voix ? "" : voix.peutParler() ? (voix.micro() ? "on" : "off") : voix.mainLevee() ? "main" : "demander");
  function creerBoutonMicro() {
    const etat = etatMicro();
    const [texte, fond] =
      etat === "on" ? [t("maquette_casque_micro_on"), "rgba(22,163,74,0.9)"]
      : etat === "off" ? [t("maquette_casque_micro_off"), "rgba(71,85,105,0.9)"]
      : etat === "main" ? [t("maquette_casque_main_levee"), "rgba(217,119,6,0.95)"]
      : [t("maquette_casque_demander_parole"), "rgba(71,85,105,0.9)"];
    const b = creerEtiquette(texte, "", fond);
    b.userData.action = "micro";
    b.userData.etat = etat;
    return b;
  }
  if (voix) boutons.splice(1, 0, creerBoutonMicro());
  function preparerBouton(b: THREE.Sprite, i: number) {
    b.position.set((i - (boutons.length - 1) / 2) * 0.32, 0, 0);
    b.scale.set(0.26, 0.104, 1);
    b.userData.largeur = 0.26;
    b.material.depthTest = false;
    b.renderOrder = 10;
    barre.add(b);
  }
  boutons.forEach(preparerBouton);
  // Bouton Quitter : « Confirmer ? » pendant 3 s apres un premier clic.
  let confirmerQuitterJusque = 0;
  function remplacerBoutonQuitter(texte: string, fond: string) {
    const i = boutons.findIndex((b) => b.userData.action === "quitter");
    if (i < 0) return;
    const ancien = boutons[i];
    barre.remove(ancien);
    ancien.material.map?.dispose();
    ancien.material.dispose();
    const nouveau = creerEtiquette(texte, "", fond);
    nouveau.userData.action = "quitter";
    boutons[i] = nouveau;
    preparerBouton(nouveau, i);
  }
  function demanderConfirmationQuitter() {
    confirmerQuitterJusque = performance.now() + 3000;
    remplacerBoutonQuitter(t("maquette_casque_confirmer_quitter"), "rgba(185,28,28,0.95)");
    setTimeout(() => {
      if (performance.now() >= confirmerQuitterJusque) remplacerBoutonQuitter(t("visite_vr_quitter"), "rgba(220,38,38,0.85)");
    }, 3100);
  }
  function majBoutonMicro() {
    const i = boutons.findIndex((b) => b.userData.action === "micro");
    if (i < 0) return;
    const ancien = boutons[i];
    barre.remove(ancien);
    ancien.material.map?.dispose();
    ancien.material.dispose();
    boutons[i] = creerBoutonMicro();
    preparerBouton(boutons[i], i);
  }
  // La parole peut changer pendant la visite (choix de l'admin) : le bouton suit.
  const suiviMicro = voix
    ? setInterval(() => {
        const b = boutons.find((x) => x.userData.action === "micro");
        if (b && b.userData.etat !== etatMicro()) majBoutonMicro();
      }, 500)
    : null;
  session.addEventListener("end", () => {
    if (suiviMicro) clearInterval(suiviMicro);
  });
  let barrePlacee = false;
  const devantBarre = new THREE.Vector3();
  const cibleBarre = new THREE.Vector3();
  function placerBarre(dt: number) {
    const tete = renderer.xr.getCamera();
    tete.getWorldDirection(devantBarre);
    devantBarre.y = 0;
    if (devantBarre.lengthSq() < 1e-4) return;
    devantBarre.normalize();
    // Bas du champ de vision, pres des genoux : loin de la maquette, on ne l'accroche pas en la tournant.
    cibleBarre.copy(tete.position).addScaledVector(devantBarre, 0.6);
    cibleBarre.y -= 0.85;
    // Suit le regard en douceur (sans trembler a chaque mouvement de tete).
    barre.position.lerp(cibleBarre, barrePlacee ? Math.min(1, dt * 2) : 1);
    barre.lookAt(tete.position);
    barrePlacee = true;
  }

  let taille = TAILLE_DEPART; // plus grande dimension actuelle (m)
  let dimensionFichier = 1; // plus grande dimension dans le fichier
  let melangeur: THREE.AnimationMixer | null = null;
  let toucheParVisiteur = !!groupe; // en groupe : pas de rotation automatique (tous synchronises)
  let derniereManip = -1e9; // dernier geste du visiteur sur la maquette (partage au groupe)
  let hauteurFichier = 1;
  let rayonFichier = 1; // demi-diagonale : sphere qui contient la maquette
  // Zone invisible autour de la maquette : c'est elle que le rayon « attrape » pour tourner.
  const zone = new THREE.Mesh(
    new THREE.SphereGeometry(1, 16, 12),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false, side: THREE.DoubleSide })
  );
  socle.add(zone);
  const axeY = new THREE.Vector3(0, 1, 0);
  const rotation = new THREE.Quaternion();
  function tourner(axe: THREE.Vector3, angle: number) {
    pivot.quaternion.premultiply(rotation.setFromAxisAngle(axe, angle));
    piloteActif = false; // le visiteur reprend la main
    if (toucheParVisiteur) derniereManip = performance.now();
  }

  // Pilotage par l'agent : orientation et taille visees, rejointes en douceur.
  let piloteActif = false;
  const vCentre = new THREE.Vector3();
  let numeroPilote = pilote?.numero ?? 0;
  const orientationCible = new THREE.Quaternion();
  let tailleCible = TAILLE_DEPART;
  const axeX = new THREE.Vector3(1, 0, 0);
  const qY = new THREE.Quaternion();
  const qX = new THREE.Quaternion();
  // Point de la maquette vise par l'agent : il passe au centre du pivot (on tourne et zoome autour).
  const centreFichier = new THREE.Vector3();
  const centreVise = new THREE.Vector3();
  let modeleCharge: THREE.Object3D | null = null;
  let finAnnoncee = false;
  function suivrePilote() {
    if (pilote?.fin && !finAnnoncee) {
      finAnnoncee = true;
      piloteActif = false;
      afficherMessage(t("maquette_suivre_termine"), "#fde68a");
      setTimeout(() => {
        if (message) {
          socle.remove(message);
          message.material.map?.dispose();
          message.material.dispose();
          message = null;
        }
      }, 6000);
    }
    if (!pilote?.etat || pilote.numero === numeroPilote || pilote.fin) return;
    numeroPilote = pilote.numero;
    const { theta, phi, zoom: z } = pilote.etat;
    // Vue de l'agent depuis (theta, phi) = maquette tournee de -theta, puis basculee vers le
    // visiteur de (PI/2 - phi) : il la voit sous le meme angle que l'agent.
    qY.setFromAxisAngle(axeY, -theta);
    qX.setFromAxisAngle(axeX, Math.PI / 2 - phi);
    orientationCible.copy(qX).multiply(qY);
    tailleCible = Math.min(TAILLE_MAX, Math.max(TAILLE_MIN, TAILLE_DEPART * z));
    const c = pilote.etat.cible;
    if (c) centreVise.set(c[0], c[1], c[2]);
    else centreVise.copy(centreFichier);
    piloteActif = true;
    toucheParVisiteur = true;
  }

  function appliquerTaille() {
    const echelle = taille / dimensionFichier;
    pivot.scale.setScalar(echelle);
    // La maquette tourne autour de son centre, qui reste au-dessus de l'anneau.
    pivot.position.y = (hauteurFichier / 2) * echelle;
    zone.position.y = pivot.position.y;
    zone.scale.setScalar(Math.max(0.12, rayonFichier * echelle));
    const rayon = Math.max(0.12, taille * 0.6);
    plateau.scale.setScalar(rayon);
  }
  function changerTaille(facteur: number) {
    piloteActif = false;
    taille = Math.min(TAILLE_MAX, Math.max(TAILLE_MIN, taille * facteur));
    derniereManip = performance.now();
    appliquerTaille();
  }

  // Bouton « Taille de depart » : maquette remise comme a l'ouverture, devant le visiteur.
  function revenirAuDepart() {
    piloteActif = false;
    rotationPointeur.manette = null;
    zoom.manette = null;
    saisie.manette = null;
    taille = TAILLE_DEPART;
    pivot.quaternion.identity();
    modeleCharge?.position.copy(centreFichier).negate();
    centreVise.copy(centreFichier);
    const tete = renderer.xr.getCamera();
    const devant = new THREE.Vector3();
    tete.getWorldDirection(devant);
    devant.y = 0;
    if (devant.lengthSq() < 1e-4) devant.set(0, 0, -1);
    devant.normalize();
    socle.position.copy(tete.position).addScaledVector(devant, 1.2);
    socle.position.y = tete.position.y - 0.55;
    derniereManip = performance.now();
    appliquerTaille();
  }

  function afficherMessage(texte: string, couleur = "#7dd3fc") {
    if (message) {
      socle.remove(message);
      message.material.map?.dispose();
      message.material.dispose();
    }
    message = creerEtiquette(texte, "", "rgba(2,6,23,0.85)", couleur);
    message.position.set(0, 0.35, 0);
    message.scale.set(0.5, 0.2, 1);
    socle.add(message);
  }

  // Chargement de la maquette (en parallele de l'ouverture du casque).
  const draco = new DRACOLoader();
  draco.setDecoderPath("/draco/");
  draco.setDecoderConfig({ type: "wasm" });
  const chargeur = new GLTFLoader();
  chargeur.setDRACOLoader(draco);
  chargeur
    .loadAsync(url)
    .then((gltf) => {
      const modele = gltf.scene;
      // Centre la maquette et pose sa base sur le socle, quelle que soit son origine.
      const boite = new THREE.Box3().setFromObject(modele);
      const dims = boite.getSize(new THREE.Vector3());
      const centreBoite = boite.getCenter(new THREE.Vector3());
      dimensionFichier = Math.max(dims.x, dims.y, dims.z) || 1;
      hauteurFichier = dims.y || 1;
      rayonFichier = dims.length() / 2 || 1;
      modele.position.copy(centreBoite).negate();
      centreFichier.copy(centreBoite);
      centreVise.copy(centreBoite);
      modeleCharge = modele;
      pivot.add(modele);
      appliquerTaille();
      if (gltf.animations.length) {
        melangeur = new THREE.AnimationMixer(modele);
        gltf.animations.forEach((a) => melangeur!.clipAction(a).play());
      }
      if (message) {
        socle.remove(message);
        message.material.map?.dispose();
        message.material.dispose();
        message = null;
      }
    })
    .catch(() => afficherMessage(t("maquette_casque_erreur"), "#fca5a5"));

  // Manettes ou mains : rayon pour viser, gachette (ou pincement) pour les boutons,
  // bouton lateral (grip) maintenu pour saisir la maquette.
  const raycaster = new THREE.Raycaster();
  const saisie: { manette: THREE.XRTargetRaySpace | null; decalage: THREE.Vector3 } = { manette: null, decalage: new THREE.Vector3() };
  // Rotation au pointeur : manette qui tient la maquette et direction visee a l'image precedente.
  const rotationPointeur: { manette: THREE.XRTargetRaySpace | null; lacet: number; tangage: number } = { manette: null, lacet: 0, tangage: 0 };
  // Zoom a deux mains : seconde manette, ecart des mains et taille au debut du geste.
  const zoom: { manette: THREE.XRTargetRaySpace | null; ecart: number; taille: number } = { manette: null, ecart: 1, taille: TAILLE_DEPART };
  const direction = new THREE.Vector3();
  function viseeDe(manette: THREE.XRTargetRaySpace) {
    direction.set(0, 0, -1).applyQuaternion(manette.quaternion);
    return { lacet: Math.atan2(direction.x, -direction.z), tangage: Math.asin(Math.max(-1, Math.min(1, direction.y))) };
  }
  function viseMaquette(manette: THREE.XRTargetRaySpace) {
    raycaster.setFromXRController(manette);
    return raycaster.intersectObject(zone, false).length > 0;
  }

  const manettes = [0, 1].map((i) => {
    const manette = renderer.xr.getController(i);
    const rayon = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1)]),
      new THREE.LineBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.7 })
    );
    rayon.scale.z = 3;
    manette.add(rayon);
    manette.addEventListener("selectstart", () => {
      // Un bouton : retenu ici, et declenche seulement si la gachette est relachee dessus
      // (une rotation qui finit sur un bouton ne le declenche plus).
      const bouton = objetVise(manette);
      manette.userData.boutonDepart = bouton;
      if (bouton) return;
      // L'autre main tient deja la maquette : les deux gachettes ensemble = zoom.
      if (rotationPointeur.manette && rotationPointeur.manette !== manette) {
        zoom.manette = manette;
        zoom.ecart = Math.max(0.02, manette.position.distanceTo(rotationPointeur.manette.position));
        zoom.taille = taille;
        return;
      }
      // Gachette n'importe ou (hors boutons) : on tient la maquette. Plus besoin de la viser :
      // une fois tres agrandie, elle entoure le visiteur et ne se vise plus.
      rotationPointeur.manette = manette;
      Object.assign(rotationPointeur, viseeDe(manette));
      toucheParVisiteur = true;
      // Petite pression rapide sans bouger = poser une fleche (voir « selectend »).
      manette.userData.appui = { debut: performance.now(), ...viseeDe(manette) };
    });
    manette.addEventListener("selectend", () => {
      const appui = manette.userData.appui as { debut: number; lacet: number; tangage: number } | undefined;
      manette.userData.appui = undefined;
      if (appui && !zoom.manette && rotationPointeur.manette === manette && performance.now() - appui.debut < 280) {
        const v = viseeDe(manette);
        if (Math.abs(v.lacet - appui.lacet) < 0.05 && Math.abs(v.tangage - appui.tangage) < 0.05) poserFleche(manette);
      }
      if (zoom.manette === manette) zoom.manette = null;
      else if (rotationPointeur.manette === manette) {
        // La main qui tenait la maquette la lache : l'autre (si elle zoomait) prend le relais.
        rotationPointeur.manette = zoom.manette;
        zoom.manette = null;
        if (rotationPointeur.manette) Object.assign(rotationPointeur, viseeDe(rotationPointeur.manette));
      }
    });
    manette.addEventListener("select", () => {
      const vise = objetVise(manette);
      const depart = manette.userData.boutonDepart;
      manette.userData.boutonDepart = null;
      if (!vise || vise !== depart) return;
      const action = vise.userData.action;
      if (action === "quitter") {
        // Deux clics pour quitter : le premier demande confirmation pendant 3 s.
        if (performance.now() < confirmerQuitterJusque) session.end();
        else demanderConfirmationQuitter();
        return;
      }
      else if (action === "depart") revenirAuDepart();
      else if (action === "micro" && voix) {
        if (voix.peutParler()) voix.basculerMicro();
        else voix.leverMain(!voix.mainLevee());
        majBoutonMicro();
      }
    });
    manette.addEventListener("squeezestart", () => {
      saisie.manette = manette;
      saisie.decalage.copy(socle.position).sub(manette.position);
      toucheParVisiteur = true;
    });
    manette.addEventListener("squeezeend", () => {
      if (saisie.manette === manette) saisie.manette = null;
    });
    scene.add(manette);
    return manette;
  });

  function objetVise(manette: THREE.XRTargetRaySpace): THREE.Object3D | null {
    raycaster.setFromXRController(manette);
    raycaster.camera = renderer.xr.getCamera();
    return raycaster.intersectObjects(boutons, false)[0]?.object || null;
  }

  // --- Fleches : montrer un endroit de la maquette (balcon, appartement...) a tout le monde ---
  const tableauFleches = groupe?.fleches || pilote?.fleches;
  const envoyerFleche = groupe?.envoyerFleche || pilote?.envoyerFleche;
  const monNomFleche = groupe?.monNom || t("maquette_fleche_client");
  const versLocal = new THREE.Matrix4();
  function poserFleche(manette: THREE.XRTargetRaySpace) {
    if (!modeleCharge || !envoyerFleche) return;
    raycaster.setFromXRController(manette);
    const touche = raycaster.intersectObject(modeleCharge, true).find((h) => h.face);
    if (!touche || !touche.face) return;
    const p = modeleCharge.worldToLocal(touche.point.clone());
    versLocal.copy(modeleCharge.matrixWorld).invert();
    const n = touche.face.normal.clone().transformDirection(touche.object.matrixWorld).transformDirection(versLocal);
    envoyerFleche(nouvelleFleche([p.x, p.y, p.z], [n.x, n.y, n.z], monNomFleche));
  }
  const geoCone = new THREE.ConeGeometry(0.018, 0.05, 16);
  const geoAnneauFleche = new THREE.RingGeometry(0.014, 0.022, 32);
  const matFleche = new THREE.MeshBasicMaterial({ color: 0xfbbf24, depthTest: false, transparent: true });
  const matAnneauFleche = new THREE.MeshBasicMaterial({ color: 0xfbbf24, side: THREE.DoubleSide, depthTest: false, transparent: true, opacity: 0.9 });
  interface ObjetFleche {
    cone: THREE.Mesh;
    anneau: THREE.Mesh;
    etiquette: THREE.Sprite;
  }
  const objetsFleches = new Map<string, ObjetFleche>();
  const axeHaut = new THREE.Vector3(0, 1, 0);
  const vPointFleche = new THREE.Vector3();
  const vNormaleFleche = new THREE.Vector3();
  function retirerFleche(id: string) {
    const o = objetsFleches.get(id);
    if (!o) return;
    scene.remove(o.cone, o.anneau, o.etiquette);
    o.etiquette.material.map?.dispose();
    o.etiquette.material.dispose();
    objetsFleches.delete(id);
  }
  function majFleches() {
    const liste: Fleche[] = tableauFleches?.liste() || [];
    const maintenant = performance.now();
    for (const id of [...objetsFleches.keys()]) if (!liste.some((f) => f.id === id && maintenant - f.recu < DUREE_FLECHE)) retirerFleche(id);
    if (!modeleCharge) return;
    for (const f of liste) {
      if (maintenant - f.recu >= DUREE_FLECHE) continue;
      let o = objetsFleches.get(f.id);
      if (!o) {
        const etiquette = creerEtiquette(f.nom || "👆", "", "rgba(120,53,15,0.9)", "#fef3c7");
        etiquette.scale.set(0.2, 0.08, 1);
        etiquette.material.depthTest = false;
        o = { cone: new THREE.Mesh(geoCone, matFleche), anneau: new THREE.Mesh(geoAnneauFleche, matAnneauFleche), etiquette };
        o.cone.renderOrder = o.anneau.renderOrder = etiquette.renderOrder = 11;
        scene.add(o.cone, o.anneau, etiquette);
        objetsFleches.set(f.id, o);
      }
      modeleCharge.localToWorld(vPointFleche.set(f.p[0], f.p[1], f.p[2]));
      vNormaleFleche.set(f.n[0], f.n[1], f.n[2]).transformDirection(modeleCharge.matrixWorld).normalize();
      // La fleche flotte au-dessus du point et pointe vers lui, en sautillant.
      const saut = 0.045 + Math.sin(maintenant / 180) * 0.012;
      o.cone.position.copy(vPointFleche).addScaledVector(vNormaleFleche, saut);
      o.cone.quaternion.setFromUnitVectors(axeHaut, vNormaleFleche.clone().negate());
      o.anneau.position.copy(vPointFleche).addScaledVector(vNormaleFleche, 0.002);
      o.anneau.lookAt(vPointFleche.clone().add(vNormaleFleche));
      o.anneau.scale.setScalar(1 + ((maintenant / 900) % 1) * 0.8);
      o.etiquette.position.copy(vPointFleche).addScaledVector(vNormaleFleche, saut + 0.07);
    }
  }

  // --- Visite groupee : la table partagee ---------------------------------------------------
  // Repere de la table : commun a tous. Chaque casque a une place (un angle) autour de la table ;
  // on passe de son propre socle a la table en tournant de cet angle autour de l'axe vertical.
  const qPlace = new THREE.Quaternion();
  const qInverse = new THREE.Quaternion();
  const qTemp = new THREE.Quaternion();
  const vTemp = new THREE.Vector3();
  const vDir = new THREE.Vector3();
  const avant = new THREE.Vector3(0, 0, -1);
  let maPlace = 0;
  let dernierEnvoiMaquette = 0;
  let maquetteAEnvoyer = false;
  let numeroMaquette = -1;
  let dernierEnvoiPose = 0;
  let dernierePose: number[] | null = null;
  const cibleOrientation = new THREE.Quaternion();
  let cibleTaille = TAILLE_DEPART;
  let cibleConnue = false;

  interface Avatar {
    objet: THREE.Group;
    tete: THREE.Group;
    etiquette: THREE.Sprite;
    mains: THREE.Group[];
    nom: string;
  }
  const avatars = new Map<string, Avatar>();
  const matTete = new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.55 });
  const matVisiere = new THREE.MeshBasicMaterial({ color: 0x0f172a, transparent: true, opacity: 0.85 });
  const matMain = new THREE.MeshBasicMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.75 });
  const matRayon = new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.6 });
  const geoTete = new THREE.SphereGeometry(0.09, 20, 14);
  const geoVisiere = new THREE.BoxGeometry(0.15, 0.055, 0.05);
  const geoMain = new THREE.SphereGeometry(0.025, 12, 8);
  const geoRayon = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1.2)]);

  function nomDe(id: string) {
    return groupe?.membres.find((m) => m.id === id)?.nom || "";
  }
  function creerAvatar(id: string): Avatar {
    const objet = new THREE.Group();
    const tete = new THREE.Group();
    tete.add(new THREE.Mesh(geoTete, matTete));
    const visiere = new THREE.Mesh(geoVisiere, matVisiere);
    visiere.position.set(0, 0.005, -0.07);
    tete.add(visiere);
    objet.add(tete);
    const nom = nomDe(id);
    const etiquette = creerEtiquette(nom || "...", "", "rgba(2,6,23,0.8)", "#e0f2fe");
    etiquette.scale.set(0.28, 0.112, 1);
    objet.add(etiquette);
    const mains = [0, 1].map(() => {
      const main = new THREE.Group();
      main.add(new THREE.Mesh(geoMain, matMain));
      main.add(new THREE.Line(geoRayon, matRayon));
      main.visible = false;
      objet.add(main);
      return main;
    });
    scene.add(objet);
    const avatar = { objet, tete, etiquette, mains, nom };
    avatars.set(id, avatar);
    return avatar;
  }
  function retirerAvatar(id: string) {
    const a = avatars.get(id);
    if (!a) return;
    scene.remove(a.objet);
    a.etiquette.material.map?.dispose();
    a.etiquette.material.dispose();
    avatars.delete(id);
  }
  // Point du repere de la table -> point de la piece du visiteur (et l'inverse).
  function tableVersMonde(x: number, y: number, z: number, cible: THREE.Vector3) {
    return socle.localToWorld(cible.set(x, y, z).applyQuaternion(qInverse));
  }
  function mondeVersTable(point: THREE.Vector3, cible: THREE.Vector3) {
    return socle.worldToLocal(cible.copy(point)).applyQuaternion(qPlace);
  }

  function synchroniserGroupe(dt: number) {
    if (!groupe) return;
    const maintenant = performance.now();
    maPlace = placesAutourDeLaTable(groupe.membres).get(groupe.monId) ?? 0;
    qPlace.setFromAxisAngle(axeY, maPlace);
    qInverse.copy(qPlace).invert();

    // 1. La maquette : si je la manipule, je partage ; sinon je suis le groupe.
    const manipule = maintenant - derniereManip < 200;
    if (manipule) {
      maquetteAEnvoyer = true;
      cibleConnue = false;
    }
    if (maquetteAEnvoyer && maintenant - dernierEnvoiMaquette > 100) {
      dernierEnvoiMaquette = maintenant;
      maquetteAEnvoyer = manipule; // le dernier etat part toujours, juste apres le geste
      qTemp.copy(qPlace).multiply(pivot.quaternion);
      groupe.envoyerMaquette([qTemp.x, qTemp.y, qTemp.z, qTemp.w], taille);
      numeroMaquette = -1;
    }
    if (!manipule && !maquetteAEnvoyer) {
      // Personne n'y a encore touche : la meme orientation (celle de la table) pour tous.
      const etat = groupe.maquette ?? { q: [0, 0, 0, 1], taille: TAILLE_DEPART, numero: 0 };
      if (etat.numero !== numeroMaquette || !cibleConnue) {
        numeroMaquette = etat.numero;
        const [x, y, z, w] = etat.q;
        cibleOrientation.set(x, y, z, w).normalize();
        cibleTaille = Math.min(TAILLE_MAX, Math.max(TAILLE_MIN, etat.taille));
        cibleConnue = true;
      }
      // Orientation commune vue depuis ma place.
      qTemp.copy(qInverse).multiply(cibleOrientation);
      pivot.quaternion.slerp(qTemp, Math.min(1, dt * 8));
      if (Math.abs(taille - cibleTaille) > 1e-4) {
        taille += (cibleTaille - taille) * Math.min(1, dt * 8);
        appliquerTaille();
      }
    }

    // 2. Ma position (tete et mains), 5 fois par seconde au plus, seulement si elle change.
    if (maintenant - dernierEnvoiPose > 200) {
      const tete = renderer.xr.getCamera();
      const p = mondeVersTable(tete.getWorldPosition(vTemp), vTemp);
      tete.getWorldQuaternion(qTemp);
      qTemp.premultiply(qPlace);
      const pose = [p.x, p.y, p.z, qTemp.x, qTemp.y, qTemp.z, qTemp.w];
      const mains: number[][] = [];
      for (const m of manettes) {
        if (!m.visible) continue;
        const pm = mondeVersTable(m.getWorldPosition(vTemp), vTemp);
        const d = vDir.copy(avant).applyQuaternion(m.getWorldQuaternion(qTemp)).applyQuaternion(qPlace);
        mains.push([pm.x, pm.y, pm.z, d.x, d.y, d.z]);
      }
      const ecart = dernierePose ? Math.max(...pose.map((v, i) => Math.abs(v - dernierePose![i]))) : 1;
      if (ecart > 0.01 || mains.length > 0 || maintenant - dernierEnvoiPose > 1500) {
        dernierEnvoiPose = maintenant;
        dernierePose = pose;
        groupe.envoyerPose(pose, mains);
      }
    }

    // 3. Les autres participants, a leur place autour de la table.
    for (const [id, pose] of groupe.poses) {
      if (id === groupe.monId) continue;
      if (maintenant - pose.recu > 5000) {
        retirerAvatar(id);
        continue;
      }
      const a = avatars.get(id) || creerAvatar(id);
      const nom = nomDe(id);
      if (nom && nom !== a.nom) {
        retirerAvatar(id);
        continue; // recree a l'image suivante avec le bon nom
      }
      const lissage = Math.min(1, dt * 8);
      const [x, y, z, qx, qy, qz, qw] = pose.tete;
      a.tete.position.lerp(tableVersMonde(x, y, z, vTemp), a.objet.userData.place ? lissage : 1);
      a.tete.quaternion.slerp(qTemp.set(qx, qy, qz, qw).premultiply(qInverse), a.objet.userData.place ? lissage : 1);
      a.objet.userData.place = true;
      a.etiquette.position.copy(a.tete.position).add(vDir.set(0, 0.2, 0));
      a.mains.forEach((main, i) => {
        const m = pose.mains[i];
        main.visible = !!m;
        if (!m) return;
        main.position.lerp(tableVersMonde(m[0], m[1], m[2], vTemp), lissage);
        const d = vDir.set(m[3], m[4], m[5]).applyQuaternion(qInverse).normalize();
        main.quaternion.slerp(qTemp.setFromUnitVectors(avant, d), lissage);
      });
    }
    for (const id of [...avatars.keys()]) if (!groupe.poses.has(id)) retirerAvatar(id);
  }

  const blanc = new THREE.Color(0xffffff);
  const survol = new THREE.Color(0xbae6fd);
  const horloge = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    const dt = Math.min(0.1, horloge.getDelta());
    melangeur?.update(dt);

    // Joystick : gauche/droite = tourner, haut/bas = agrandir/reduire.
    // (Selon la manette, le joystick est sur les axes 2-3 ou 0-1 : on prend le plus fort.)
    for (const source of session.inputSources) {
      const axes = source.gamepad?.axes;
      if (!axes || axes.length < 2) continue;
      const plusFort = (a: number, b: number) => (Math.abs(a) >= Math.abs(b) ? a : b);
      const x = plusFort(axes[2] ?? 0, axes[0] ?? 0);
      const y = plusFort(axes[3] ?? 0, axes[1] ?? 0);
      if (Math.abs(x) > 0.2) {
        tourner(axeY, x * dt * 1.6);
        toucheParVisiteur = true;
      }
      if (Math.abs(y) > 0.3) changerTaille(1 - y * dt * 0.9);
    }
    suivrePilote();
    placerBarre(dt);
    if (piloteActif) {
      pivot.quaternion.slerp(orientationCible, Math.min(1, dt * 8));
      taille += (tailleCible - taille) * Math.min(1, dt * 8);
      appliquerTaille();
      if (modeleCharge) modeleCharge.position.lerp(vCentre.copy(centreVise).negate(), Math.min(1, dt * 8));
    }
    // Tant que le visiteur n'y a pas touche : la maquette tourne doucement sur elle-meme.
    if (!toucheParVisiteur) tourner(axeY, dt * 0.15);

    // Gachette maintenue sur la maquette : elle suit les mouvements du pointeur.
    if (rotationPointeur.manette && zoom.manette) {
      // Deux mains : l'ecart entre elles regle la taille (pas de rotation pendant ce temps).
      const ecart = zoom.manette.position.distanceTo(rotationPointeur.manette.position);
      taille = Math.min(TAILLE_MAX, Math.max(TAILLE_MIN, zoom.taille * (ecart / zoom.ecart)));
      piloteActif = false;
      derniereManip = performance.now();
      appliquerTaille();
      Object.assign(rotationPointeur, viseeDe(rotationPointeur.manette));
    } else if (rotationPointeur.manette) {
      const vise = viseeDe(rotationPointeur.manette);
      const dLacet = Math.atan2(Math.sin(vise.lacet - rotationPointeur.lacet), Math.cos(vise.lacet - rotationPointeur.lacet));
      const dTangage = vise.tangage - rotationPointeur.tangage;
      rotationPointeur.lacet = vise.lacet;
      rotationPointeur.tangage = vise.tangage;
      // Axe « droite » du visiteur, a l'horizontale, pour basculer la maquette vers le haut ou le bas.
      const versMaquette = new THREE.Vector3().subVectors(socle.position, renderer.xr.getCamera().position).setY(0).normalize();
      const droite = new THREE.Vector3().crossVectors(versMaquette, axeY).normalize();
      tourner(axeY, dLacet * 3);
      if (droite.lengthSq() > 0.5) tourner(droite, -dTangage * 3);
    }

    if (saisie.manette) socle.position.copy(saisie.manette.position).add(saisie.decalage);
    if (groupe) synchroniserGroupe(dt);
    majBoussole();
    if (tableauFleches) majFleches();

    // Rayon : bleu vif quand il vise la maquette (on peut la tourner).
    for (const m of manettes) {
      const ligne = m.children[0] as THREE.Line | undefined;
      const materiau = ligne?.material as THREE.LineBasicMaterial | undefined;
      if (materiau) materiau.color.set(rotationPointeur.manette === m || zoom.manette === m || viseMaquette(m) ? 0x22d3ee : 0x7dd3fc);
    }

    const vises = new Set(manettes.map((m) => objetVise(m)).filter(Boolean));
    for (const b of boutons) {
      const actif = vises.has(b);
      b.material.color.copy(actif ? survol : blanc);
      const l = b.userData.largeur * (actif ? 1.15 : 1);
      b.scale.set(l, l * 0.4, 1);
    }
    anneau.material.opacity = 0.6 + Math.sin(performance.now() / 500) * 0.25;
    renderer.render(scene, camera);
  });

  await renderer.xr.setSession(session);
  await new Promise<void>((resolve) => session.addEventListener("end", () => resolve(), { once: true }));

  renderer.setAnimationLoop(null);
  for (const id of [...avatars.keys()]) retirerAvatar(id);
  for (const id of [...objetsFleches.keys()]) retirerFleche(id);
  [geoCone, geoAnneauFleche, matFleche, matAnneauFleche].forEach((x) => x.dispose());
  [matTete, matVisiere, matMain, matRayon, geoTete, geoVisiere, geoMain, geoRayon].forEach((x) => x.dispose());
  scene.traverse((objet) => {
    const maillage = objet as THREE.Mesh;
    maillage.geometry?.dispose();
    const materiaux = Array.isArray(maillage.material) ? maillage.material : maillage.material ? [maillage.material] : [];
    for (const m of materiaux as (THREE.Material & { map?: THREE.Texture | null })[]) {
      m.map?.dispose();
      m.dispose();
    }
  });
  draco.dispose();
  pmrem.dispose();
  renderer.dispose();
}
