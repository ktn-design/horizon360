// Catalogue des equipements et services, en un seul endroit : cases a cocher dans l'admin,
// affichage sur les fiches et filtres de recherche. Pour ajouter un equipement, il suffit
// de l'ajouter ici (aucune modification de la base : colonne equipements text[]).
//
// Les caracteristiques qui existaient deja en colonnes separees (wifi, piscine, parking,
// climatisation, petit-dejeuner...) restent gerees par leurs cases habituelles et ne sont
// pas repetees ici.

export type TypeBien = "maison" | "hotel" | "salle";

export interface Equipement {
  id: string;
  fr: string;
  en: string;
  icone: string;
  categorie: CategorieEquipement;
  pour: TypeBien[];
}

export type CategorieEquipement = "energie" | "confort" | "securite" | "services" | "exterieur" | "evenement";

export const CATEGORIES: Record<CategorieEquipement, { fr: string; en: string; couleur: string }> = {
  energie: { fr: "Électricité et eau", en: "Power and water", couleur: "from-amber-400 to-orange-500" },
  confort: { fr: "Confort", en: "Comfort", couleur: "from-sky-400 to-blue-600" },
  securite: { fr: "Sécurité", en: "Security", couleur: "from-emerald-400 to-teal-600" },
  services: { fr: "Services", en: "Services", couleur: "from-violet-500 to-fuchsia-600" },
  exterieur: { fr: "Extérieur", en: "Outdoors", couleur: "from-lime-400 to-green-600" },
  evenement: { fr: "Pour votre événement", en: "For your event", couleur: "from-rose-400 to-pink-600" },
};

const M: TypeBien = "maison";
const H: TypeBien = "hotel";
const S: TypeBien = "salle";

export const EQUIPEMENTS: Equipement[] = [
  // Electricite et eau
  { id: "groupe_electrogene", fr: "Groupe électrogène", en: "Power generator", icone: "⚡", categorie: "energie", pour: [M, H, S] },
  { id: "panneaux_solaires", fr: "Panneaux solaires", en: "Solar panels", icone: "☀️", categorie: "energie", pour: [M, H, S] },
  { id: "onduleur", fr: "Onduleur / batteries", en: "Inverter / batteries", icone: "🔋", categorie: "energie", pour: [M, H, S] },
  { id: "eau_courante", fr: "Eau courante", en: "Running water", icone: "🚰", categorie: "energie", pour: [M, H, S] },
  { id: "forage", fr: "Forage / citerne d'eau", en: "Borehole / water tank", icone: "💧", categorie: "energie", pour: [M, H, S] },
  { id: "eau_chaude", fr: "Eau chaude", en: "Hot water", icone: "🚿", categorie: "energie", pour: [M, H] },

  // Confort
  { id: "cuisine_equipee", fr: "Cuisine équipée", en: "Equipped kitchen", icone: "🍳", categorie: "confort", pour: [M] },
  { id: "television", fr: "Télévision", en: "Television", icone: "📺", categorie: "confort", pour: [M, H] },
  { id: "ventilateurs", fr: "Ventilateurs", en: "Fans", icone: "🌀", categorie: "confort", pour: [M, H, S] },
  { id: "ascenseur", fr: "Ascenseur", en: "Elevator", icone: "🛗", categorie: "confort", pour: [M, H, S] },
  { id: "buanderie", fr: "Buanderie", en: "Laundry room", icone: "🧺", categorie: "confort", pour: [M] },
  { id: "acces_handicape", fr: "Accès personnes à mobilité réduite", en: "Wheelchair accessible", icone: "♿", categorie: "confort", pour: [M, H, S] },
  { id: "animaux", fr: "Animaux acceptés", en: "Pets allowed", icone: "🐾", categorie: "confort", pour: [M, H] },
  { id: "spa", fr: "Spa / massage", en: "Spa / massage", icone: "💆", categorie: "confort", pour: [H] },
  { id: "bar", fr: "Bar", en: "Bar", icone: "🍸", categorie: "confort", pour: [H, S] },

  // Securite
  { id: "gardiennage", fr: "Gardiennage / sécurité 24 h/24", en: "24/7 security guard", icone: "💂", categorie: "securite", pour: [M, H, S] },
  { id: "cameras", fr: "Caméras de surveillance", en: "Security cameras", icone: "📹", categorie: "securite", pour: [M, H, S] },
  { id: "cloture", fr: "Clôture / mur d'enceinte", en: "Fenced / walled", icone: "🧱", categorie: "securite", pour: [M, S] },
  { id: "coffre_fort", fr: "Coffre-fort", en: "Safe", icone: "🔐", categorie: "securite", pour: [H] },
  { id: "extincteurs", fr: "Extincteurs", en: "Fire extinguishers", icone: "🧯", categorie: "securite", pour: [M, H, S] },

  // Services (hotel surtout)
  { id: "reception_24h", fr: "Réception 24 h/24", en: "24-hour front desk", icone: "🛎️", categorie: "services", pour: [H] },
  { id: "room_service", fr: "Service en chambre", en: "Room service", icone: "🍽️", categorie: "services", pour: [H] },
  { id: "navette_aeroport", fr: "Navette aéroport", en: "Airport shuttle", icone: "🚐", categorie: "services", pour: [H] },
  { id: "blanchisserie", fr: "Blanchisserie / pressing", en: "Laundry service", icone: "👔", categorie: "services", pour: [H] },
  { id: "salle_conference", fr: "Salle de conférence", en: "Conference room", icone: "🗣️", categorie: "services", pour: [H] },
  { id: "menage", fr: "Ménage inclus", en: "Cleaning included", icone: "🧹", categorie: "services", pour: [M, H, S] },

  // Exterieur
  { id: "garage", fr: "Garage", en: "Garage", icone: "🚘", categorie: "exterieur", pour: [M] },
  { id: "balcon_terrasse", fr: "Balcon / terrasse", en: "Balcony / terrace", icone: "🌅", categorie: "exterieur", pour: [M, H] },
  { id: "dependance", fr: "Dépendance / logement du gardien", en: "Outbuilding / guard house", icone: "🏚️", categorie: "exterieur", pour: [M] },
  { id: "espace_exterieur", fr: "Espace extérieur / jardin", en: "Outdoor area / garden", icone: "🌳", categorie: "exterieur", pour: [H, S] },
  { id: "aire_jeux", fr: "Aire de jeux pour enfants", en: "Children's playground", icone: "🛝", categorie: "exterieur", pour: [M, H, S] },

  // Evenement (salles)
  { id: "tables_chaises", fr: "Tables et chaises", en: "Tables and chairs", icone: "🪑", categorie: "evenement", pour: [S] },
  { id: "nappes_housses", fr: "Nappes et housses de chaises", en: "Tablecloths and chair covers", icone: "🎀", categorie: "evenement", pour: [S] },
  { id: "decoration", fr: "Décoration", en: "Decoration", icone: "🎈", categorie: "evenement", pour: [S] },
  { id: "scene", fr: "Scène / podium", en: "Stage / podium", icone: "🎤", categorie: "evenement", pour: [S] },
  { id: "dj", fr: "DJ / animation", en: "DJ / entertainment", icone: "🎧", categorie: "evenement", pour: [S] },
  { id: "ecran_projecteur", fr: "Écran et projecteur", en: "Screen and projector", icone: "📽️", categorie: "evenement", pour: [S, H] },
  { id: "vestiaire", fr: "Vestiaire / loge", en: "Cloakroom / dressing room", icone: "🧥", categorie: "evenement", pour: [S] },
  { id: "toilettes", fr: "Toilettes", en: "Toilets", icone: "🚻", categorie: "evenement", pour: [S] },
  { id: "service_traiteur", fr: "Personnel de service", en: "Waiting staff", icone: "🤵", categorie: "evenement", pour: [S] },
  { id: "photographe", fr: "Photographe / vidéaste", en: "Photographer / videographer", icone: "📸", categorie: "evenement", pour: [S] },
];

export function equipementsPour(type: TypeBien): Equipement[] {
  return EQUIPEMENTS.filter((e) => e.pour.includes(type));
}

export function equipementParId(id: string): Equipement | undefined {
  return EQUIPEMENTS.find((e) => e.id === id);
}

// Salles de fete : qui fournit la nourriture et les boissons.
export type OffreRestauration = "incluse" | "option" | "a_apporter";

export const OFFRES_RESTAURATION: { id: OffreRestauration; fr: string; en: string; couleur: string }[] = [
  { id: "incluse", fr: "Incluse (offerte par la salle)", en: "Included (provided by the venue)", couleur: "bg-emerald-100 text-emerald-800 ring-emerald-300" },
  { id: "option", fr: "En option (payante, sur demande)", en: "Optional (extra charge)", couleur: "bg-amber-100 text-amber-800 ring-amber-300" },
  { id: "a_apporter", fr: "À apporter par le client", en: "Bring your own", couleur: "bg-sky-100 text-sky-800 ring-sky-300" },
];

export function libelleRestauration(offre: OffreRestauration | undefined, langue: "fr" | "en"): string {
  const o = OFFRES_RESTAURATION.find((x) => x.id === offre);
  return o ? o[langue] : "";
}

export function estOffreRestauration(v: unknown): v is OffreRestauration {
  return v === "incluse" || v === "option" || v === "a_apporter";
}
