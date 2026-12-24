export type StatutBien = "disponible" | "loue" | "vendu" | "indisponible";
export type TypeTransaction = "vente" | "location" | "location_courte_duree";
// Salles de fete : qui fournit la nourriture / les boissons.
export type OffreRestauration = "incluse" | "option" | "a_apporter";

export type TypeEvenement = "mariage" | "anniversaire" | "bal" | "deuil" | "fete" | "conference" | "polyvalente";

export interface Localisation {
  pays: string;
  province: string;
  ville: string;
  quartier?: string;
}

// Types de reperes d'une visite 360 (absent = "piece", pour les visites deja creees).
// piece : vers une autre piece | deplacement : fleche au sol vers un autre point de la meme piece
// lien : site, video ou autre bien | objet : fiche (photo, marque, provenance...)
// hologramme : image publicitaire flottante | video : ecran flottant ou plaque sur un mur
// mesure : cote entre deux points (« 3 m »)
// youtube : rectangle (4 coins) qui lance une ou plusieurs videos YouTube / Vimeo
export type TypeRepere360 = "piece" | "deplacement" | "lien" | "objet" | "hologramme" | "video" | "mesure" | "youtube";

export interface PositionVue {
  yaw: number;
  pitch: number;
}

export interface Hotspot360 {
  id: string;
  yaw: number;
  pitch: number;
  label: string;
  // Adresse de la photo 360 visee (piece, deplacement). Vide pour les autres types.
  panoramaCible: string;
  type?: TypeRepere360;
  // Lien (repere-lien), ou lien optionnel d'un hologramme.
  lienUrl?: string;
  // Photo de l'objet, image de l'hologramme.
  imageUrl?: string;
  marque?: string;
  provenance?: string;
  description?: string;
  // Video : fichier .mp4 / .webm.
  videoUrl?: string;
  // Rectangle YouTube : liens des videos (YouTube ou Vimeo), lues l'une apres l'autre.
  liensVideo?: string[];
  // Video plaquee sur un mur, rectangle YouTube : les 4 coins (haut gauche, haut droit, bas droit, bas gauche).
  coins?: PositionVue[];
  // Video flottante : ecran classique ou « hologramme » (semi-transparente, halo, flotte).
  styleVideo?: "ecran" | "hologramme";
  // Largeur d'un hologramme ou d'une video flottante, en pixels a zoom moyen.
  taille?: number;
  // Regie publicitaire : annonceur (marque, magasin...) et texte du bouton de la fiche.
  annonceur?: string;
  bouton?: "voir" | "acheter" | "offre" | "reserver";
  // Mesure : second point de la cote (le premier est yaw/pitch).
  fin?: PositionVue;
}

// Extra payant propose par un hotel ou une salle (petit-dejeuner, kayak, traiteur...).
export type FacturationExtra = "forfait" | "par_nuit" | "par_personne" | "par_personne_par_nuit";

export interface Extra {
  id: string;
  nom: string;
  prix: number;
  facturation: FacturationExtra;
}

export interface Panorama360 {
  id: string;
  nom: string;
  url: string;
  hotspots: Hotspot360[];
  // Image 360 stereoscopique « haut/bas » (oeil gauche en haut, oeil droit en bas), exportee
  // par Lumion, Enscape, Twinmotion, D5... : relief dans un casque VR. Hors casque, seule
  // la moitie du haut est affichee.
  stereo?: boolean;
  // Hauteur de l'appareil photo au-dessus du sol (m), pour le metre du visiteur. Defaut 1,60 m.
  hauteurCamera?: number;
  // Variantes de la meme vue (jour/nuit, meuble/vide, decor mariage/conference...), prises du
  // meme endroit et dans la meme direction : les reperes restent valables.
  variantes?: VariantePanorama[];
  // Nom de la photo principale quand il y a des variantes (ex. « Jour »).
  nomVue?: string;
}

export interface VariantePanorama {
  id: string;
  nom: string;
  url: string;
  stereo?: boolean;
  // Image retouchee ou generee par IA : mention « Image d'illustration ».
  illustration?: boolean;
}

export interface Maison {
  id: string;
  titre: string;
  description: string;
  prix: number;
  transaction: TypeTransaction;
  statut: StatutBien;
  localisation: Localisation;
  chambres: number;
  sallesDeBain: number;
  superficie: number;
  parking: boolean;
  piscine: boolean;
  jardin: boolean;
  meublee: boolean;
  climatisation: boolean;
  internet: boolean;
  visiteVirtuelle: boolean;
  immeubleId?: string;
  photos: string[];
  panorama360Url?: string;
  panoramas?: Panorama360[];
  // Maquette 3D (fichier .glb) que le client fait tourner ; facultative.
  maquette3dUrl?: string;
  // Equipements et services (ids de lib/equipements.ts : groupe electrogene, forage...).
  equipements?: string[];
  // Position GPS (carte de la fiche). undefined : colonne pas encore creee (migration 20261212_gps.sql).
  latitude?: number | null;
  longitude?: number | null;
  // Gele : invisible sur le site public (migration 20261224_gel_maisons.sql).
  gele?: boolean;
  geleLe?: string | null;
  gelePar?: string | null;
  contact: {
    whatsapp: string;
    telephone: string;
  };
}

export interface Hotel {
  id: string;
  titre: string;
  description: string;
  prixParNuit: number;
  statut: StatutBien;
  localisation: Localisation;
  etoiles: number;
  wifi: boolean;
  parking: boolean;
  piscine: boolean;
  salleDeSport: boolean;
  restaurant: boolean;
  petitDejeunerInclus: boolean;
  climatisation: boolean;
  visiteVirtuelle: boolean;
  photos: string[];
  panorama360Url?: string;
  panoramas?: Panorama360[];
  extras?: Extra[];
  // Equipements et services (ids de lib/equipements.ts : groupe electrogene, forage...).
  equipements?: string[];
  // Position GPS (carte de la fiche). undefined : colonne pas encore creee (migration 20261212_gps.sql).
  latitude?: number | null;
  longitude?: number | null;
  contact: {
    whatsapp: string;
    telephone: string;
  };
}

export interface Salle {
  id: string;
  titre: string;
  description: string;
  prix: number;
  statut: StatutBien;
  localisation: Localisation;
  capacite: number;
  superficie: number;
  evenementsAcceptes: TypeEvenement[];
  parking: boolean;
  climatisation: boolean;
  sonorisation: boolean;
  eclairageEvenementiel: boolean;
  cuisine: boolean;
  wifi: boolean;
  visiteVirtuelle: boolean;
  photos: string[];
  panorama360Url?: string;
  panoramas?: Panorama360[];
  // Maquette 3D (fichier .glb) que le client fait tourner ; facultative.
  maquette3dUrl?: string;
  extras?: Extra[];
  // Equipements et services (ids de lib/equipements.ts : groupe electrogene, forage...).
  equipements?: string[];
  // Position GPS (carte de la fiche). undefined : colonne pas encore creee (migration 20261212_gps.sql).
  latitude?: number | null;
  longitude?: number | null;
  // undefined = non precise ; null = efface (« non precise » choisi dans l'admin).
  nourriture?: OffreRestauration | null;
  boissons?: OffreRestauration | null;
  contact: {
    whatsapp: string;
    telephone: string;
  };
}

export interface ParametresSite {
  nomSite: string;
  description: string;
  email: string;
  telephone: string;
  whatsapp: string;
  adresse: string;
  texteAPropos: string;
  imageAccueilUrl: string;
  imagesDiaporama: string[];
  imageMaisonsUrl: string;
  imagesDiaporamaMaisons: string[];
  imageHotelsUrl: string;
  imagesDiaporamaHotels: string[];
  imageSallesUrl: string;
  imagesDiaporamaSalles: string[];
  couleurBoutonMaisons: string;
  couleurBoutonHotels: string;
  couleurBoutonSalles: string;
  // Images qui defilent en fond de chaque page (publicite possible : legende + lien).
  // Cle = page (lib/fondsPages.ts). Absent tant que la migration 20261209 n'est pas appliquee.
  fondsPages?: Record<string, ImageFond[]>;
}

export interface ImageFond {
  url: string;
  // Publicite : texte de l'etiquette et lien (site de l'annonceur, fiche d'un hotel...).
  legende?: string;
  lien?: string;
}

export interface Societe {
  id: string;
  nom: string;
  description: string;
  logoUrl: string;
  whatsapp: string;
  telephone: string;
}

// Repere pose sur la maquette 3D d'un immeuble : situe un appartement (une « maison »
// rattachee a l'immeuble). position / normal : coordonnees 3D au format de model-viewer ("x y z").
export interface RepereMaquette {
  id: string;
  maisonId: string;
  libelle: string;
  position: string;
  normal: string;
}

export interface Immeuble {
  id: string;
  societeId: string;
  nom: string;
  description: string;
  localisation: Localisation;
  // La premiere photo sert de photo d'accueil.
  photos: string[];
  // Maquette 3D de l'immeuble (.glb) et reperes des appartements ; facultatifs.
  maquette3dUrl?: string;
  reperesMaquette?: RepereMaquette[];
  // Suivi du chantier : etapes datees avec photos 360 (migration 20261217_suivi_chantier.sql).
  chantier?: EtapeChantier[];
}

export interface EtapeChantier {
  id: string;
  titre: string;
  // Date AAAA-MM-JJ.
  date: string;
  // Avancement global du chantier a cette date, en %.
  avancement?: number;
  commentaire?: string;
  panoramas: Panorama360[];
}

export interface Chambre {
  id: string;
  hotelId: string;
  nom: string;
  description: string;
  prixParNuit: number;
  capacite: number;
  statut: StatutBien;
  photos: string[];
  panorama360Url?: string;
  visiteVirtuelle: boolean;
}