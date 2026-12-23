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

const TAILLE_DEPART = 0.6; // plus grande dimension de la maquette a l'ouverture (m)
const TAILLE_MIN = 0.1;
const TAILLE_MAX = 8; // au-dela, le visiteur se retrouve dans la maquette et ne la voit plus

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
export async function lancerHologrammeCasque(url: string, t: Traduire, pilote?: PiloteHologramme): Promise<void> {
  if (!navigator.xr) throw new Error("WebXR indisponible");
  // Demandee en premier, tant que le clic est « frais ». Repere « local » : origine = tete
  // du visiteur a l'ouverture (pas besoin de connaitre le sol).
  const session = await navigator.xr.requestSession("immersive-ar", { optionalFeatures: ["hand-tracking"] });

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
  boutons.forEach((b, i) => {
    b.position.set(i === 0 ? -0.16 : 0.16, 0, 0);
    b.scale.set(0.26, 0.104, 1);
    b.userData.largeur = 0.26;
    b.material.depthTest = false;
    b.renderOrder = 10;
    barre.add(b);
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
    cibleBarre.copy(tete.position).addScaledVector(devantBarre, 0.75);
    cibleBarre.y -= 0.42;
    // Suit le regard en douceur (sans trembler a chaque mouvement de tete).
    barre.position.lerp(cibleBarre, barrePlacee ? Math.min(1, dt * 2) : 1);
    barre.lookAt(tete.position.x, barre.position.y, tete.position.z);
    barrePlacee = true;
  }

  let taille = TAILLE_DEPART; // plus grande dimension actuelle (m)
  let dimensionFichier = 1; // plus grande dimension dans le fichier
  let melangeur: THREE.AnimationMixer | null = null;
  let toucheParVisiteur = false;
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
  }

  // Pilotage par l'agent : orientation et taille visees, rejointes en douceur.
  let piloteActif = false;
  let numeroPilote = pilote?.numero ?? 0;
  const orientationCible = new THREE.Quaternion();
  let tailleCible = TAILLE_DEPART;
  const axeX = new THREE.Vector3(1, 0, 0);
  const qY = new THREE.Quaternion();
  const qX = new THREE.Quaternion();
  function suivrePilote() {
    if (!pilote?.etat || pilote.numero === numeroPilote) return;
    numeroPilote = pilote.numero;
    const { theta, phi, zoom: z } = pilote.etat;
    // Vue de l'agent depuis (theta, phi) = maquette tournee de -theta, puis basculee vers le
    // visiteur de (PI/2 - phi) : il la voit sous le meme angle que l'agent.
    qY.setFromAxisAngle(axeY, -theta);
    qX.setFromAxisAngle(axeX, Math.PI / 2 - phi);
    orientationCible.copy(qX).multiply(qY);
    tailleCible = Math.min(TAILLE_MAX, Math.max(TAILLE_MIN, TAILLE_DEPART * z));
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
    const tete = renderer.xr.getCamera();
    const devant = new THREE.Vector3();
    tete.getWorldDirection(devant);
    devant.y = 0;
    if (devant.lengthSq() < 1e-4) devant.set(0, 0, -1);
    devant.normalize();
    socle.position.copy(tete.position).addScaledVector(devant, 1.2);
    socle.position.y = tete.position.y - 0.55;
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
      if (objetVise(manette)) return; // un bouton : traite au relachement (« select »)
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
    });
    manette.addEventListener("selectend", () => {
      if (zoom.manette === manette) zoom.manette = null;
      else if (rotationPointeur.manette === manette) {
        // La main qui tenait la maquette la lache : l'autre (si elle zoomait) prend le relais.
        rotationPointeur.manette = zoom.manette;
        zoom.manette = null;
        if (rotationPointeur.manette) Object.assign(rotationPointeur, viseeDe(rotationPointeur.manette));
      }
    });
    manette.addEventListener("select", () => {
      const action = objetVise(manette)?.userData.action;
      if (action === "quitter") session.end();
      else if (action === "depart") revenirAuDepart();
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
    }
    // Tant que le visiteur n'y a pas touche : la maquette tourne doucement sur elle-meme.
    if (!toucheParVisiteur) tourner(axeY, dt * 0.15);

    // Gachette maintenue sur la maquette : elle suit les mouvements du pointeur.
    if (rotationPointeur.manette && zoom.manette) {
      // Deux mains : l'ecart entre elles regle la taille (pas de rotation pendant ce temps).
      const ecart = zoom.manette.position.distanceTo(rotationPointeur.manette.position);
      taille = Math.min(TAILLE_MAX, Math.max(TAILLE_MIN, zoom.taille * (ecart / zoom.ecart)));
      piloteActif = false;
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
