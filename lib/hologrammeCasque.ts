// Maquette 3D en hologramme dans un casque (Meta Quest...) : realite mixte (« immersive-ar »),
// la vraie piece reste visible par les cameras du casque et la maquette flotte devant le
// visiteur, ramenee a une petite taille quelle que soit l'unite du fichier.
// Reserve aux casques (choix du proprietaire : pas de camera ouverte sur les telephones).
//
// Commandes : gachette sur les boutons (Taille -, Quitter, Taille +) ; bouton lateral
// (« grip ») maintenu pour saisir et deplacer la maquette ; joystick gauche/droite pour la
// tourner, haut/bas pour l'agrandir ou la reduire.

import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { creerEtiquette } from "./visiteVR";

import type { Traduire } from "./marqueurs360";

const TAILLE_DEPART = 0.6; // plus grande dimension de la maquette a l'ouverture (m)
const TAILLE_MIN = 0.1;
const TAILLE_MAX = 30;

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
export async function lancerHologrammeCasque(url: string, t: Traduire): Promise<void> {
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

  const boutonMoins = creerEtiquette(t("visite_vr_taille_moins"), "", "rgba(15,23,42,0.85)");
  const boutonQuitter = creerEtiquette(t("visite_vr_quitter"), "", "rgba(220,38,38,0.85)");
  const boutonPlus = creerEtiquette(t("visite_vr_taille_plus"), "", "rgba(15,23,42,0.85)");
  boutonMoins.userData.action = "moins";
  boutonQuitter.userData.action = "quitter";
  boutonPlus.userData.action = "plus";
  const boutons = [boutonMoins, boutonQuitter, boutonPlus];
  boutons.forEach((b, i) => {
    b.position.set((i - 1) * 0.3, -0.3, 0.25);
    b.scale.set(0.26, 0.104, 1);
    b.userData.largeur = 0.26;
    socle.add(b);
  });

  let taille = TAILLE_DEPART; // plus grande dimension actuelle (m)
  let dimensionFichier = 1; // plus grande dimension dans le fichier
  let melangeur: THREE.AnimationMixer | null = null;
  let toucheParVisiteur = false;

  function appliquerTaille() {
    pivot.scale.setScalar(taille / dimensionFichier);
    const rayon = Math.max(0.12, taille * 0.6);
    plateau.scale.setScalar(rayon);
  }
  function changerTaille(facteur: number) {
    taille = Math.min(TAILLE_MAX, Math.max(TAILLE_MIN, taille * facteur));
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
      modele.position.set(-centreBoite.x, -boite.min.y, -centreBoite.z);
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
  const manettes = [0, 1].map((i) => {
    const manette = renderer.xr.getController(i);
    const rayon = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1)]),
      new THREE.LineBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.7 })
    );
    rayon.scale.z = 3;
    manette.add(rayon);
    manette.addEventListener("select", () => {
      const vise = objetVise(manette);
      const action = vise?.userData.action;
      if (action === "quitter") session.end();
      else if (action === "moins") changerTaille(1 / 1.25);
      else if (action === "plus") changerTaille(1.25);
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
    for (const source of session.inputSources) {
      const axes = source.gamepad?.axes;
      if (!axes || axes.length < 4) continue;
      const x = axes[2];
      const y = axes[3];
      if (Math.abs(x) > 0.2) {
        pivot.rotation.y += x * dt * 1.6;
        toucheParVisiteur = true;
      }
      if (Math.abs(y) > 0.3) changerTaille(1 - y * dt * 0.9);
    }
    // Tant que le visiteur n'y a pas touche : la maquette tourne doucement.
    if (!toucheParVisiteur) pivot.rotation.y += dt * 0.15;

    if (saisie.manette) socle.position.copy(saisie.manette.position).add(saisie.decalage);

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
