import { signalerEvenement } from "./notifications";
import { supabase } from "./supabase";
import { Maison, Hotel, Salle, ParametresSite, Societe, Immeuble, Panorama360, Extra, OffreRestauration, ImageFond } from "@/types";
import { ExtraChoisi } from "./prix";
import { messageErreurBase } from "./erreurs";
import { normaliserPays } from "./pays";
import { THEME_PAR_DEFAUT, themeValide } from "./themes";

// Apres une modification dans l'admin : vide le cache des pages publiques (app/api/revalider)
// pour que les visiteurs voient le changement tout de suite. Sans effet cote serveur.
function rafraichirSitePublic() {
  if (typeof window === "undefined") return;
  supabase.auth
    .getSession()
    .then(({ data }) =>
      fetch("/api/revalider", { method: "POST", headers: { Authorization: "Bearer " + (data.session?.access_token || "") } })
    )
    .catch(() => {});
}

// Colonne maquette_3d_url envoyee seulement si la fiche en a une (ou si elle vient d'etre
// retiree : chaine vide) : tant que la migration 20261017_maquettes_3d.sql n'est pas
// appliquee, les maisons et salles sans maquette s'enregistrent normalement.
function colonneMaquette3d(url: string | undefined): { maquette_3d_url?: string | null } {
  return url === undefined ? {} : { maquette_3d_url: url || null };
}

// Meme principe pour les equipements (migration 20261207_equipements.sql) : colonnes envoyees
// seulement si la fiche en a (chargees depuis la base ou modifiees dans l'admin).
function colonneEquipements(equipements: string[] | undefined): { equipements?: string[] } {
  return equipements === undefined ? {} : { equipements };
}

// Position GPS (migration 20261212_gps.sql) : envoyee seulement si connue de la fiche.
function colonnesGps(b: { latitude?: number | null; longitude?: number | null }): { latitude?: number | null; longitude?: number | null } {
  if (b.latitude === undefined || b.longitude === undefined) return {};
  const ok = typeof b.latitude === "number" && typeof b.longitude === "number" && isFinite(b.latitude) && isFinite(b.longitude);
  return ok ? { latitude: b.latitude, longitude: b.longitude } : { latitude: null, longitude: null };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function lireGps(d: any): { latitude?: number | null; longitude?: number | null } {
  if (!d || !("latitude" in d)) return {};
  return typeof d.latitude === "number" && typeof d.longitude === "number"
    ? { latitude: d.latitude, longitude: d.longitude }
    : { latitude: null, longitude: null };
}

function colonnesRestauration(s: Salle): { nourriture?: string | null; boissons?: string | null } {
  const colonnes: { nourriture?: string | null; boissons?: string | null } = {};
  if (s.nourriture !== undefined) colonnes.nourriture = s.nourriture;
  if (s.boissons !== undefined) colonnes.boissons = s.boissons;
  return colonnes;
}

function lireRestauration(v: unknown): OffreRestauration | undefined {
  return v === "incluse" || v === "option" || v === "a_apporter" ? v : undefined;
}

function maisonVersDb(m: Maison) {
  return {
    id: m.id,
    titre: m.titre,
    description: m.description,
    prix: m.prix,
    transaction: m.transaction,
    statut: m.statut,
    pays: m.localisation.pays,
    province: m.localisation.province,
    ville: m.localisation.ville,
    quartier: m.localisation.quartier || null,
    chambres: m.chambres,
    salles_de_bain: m.sallesDeBain,
    superficie: m.superficie,
    parking: m.parking,
    piscine: m.piscine,
    jardin: m.jardin,
    meublee: m.meublee,
    climatisation: m.climatisation,
    internet: m.internet,
    visite_virtuelle: m.visiteVirtuelle,
    immeuble_id: m.immeubleId || null,
    photos: m.photos,
    panorama_360_url: m.panorama360Url || null,
    panoramas: m.panoramas || [],
    ...colonneMaquette3d(m.maquette3dUrl),
    ...colonneEquipements(m.equipements),
    ...colonnesGps(m),
    whatsapp: m.contact.whatsapp,
    telephone: m.contact.telephone,
  };
}

function dbVersMaison(d: any): Maison {
  return {
    id: d.id,
    titre: d.titre,
    description: d.description,
    prix: Number(d.prix),
    transaction: d.transaction,
    statut: d.statut,
    localisation: { pays: d.pays, province: d.province, ville: d.ville, quartier: d.quartier || undefined },
    chambres: d.chambres,
    sallesDeBain: d.salles_de_bain,
    superficie: Number(d.superficie),
    parking: d.parking,
    piscine: d.piscine,
    jardin: d.jardin,
    meublee: d.meublee,
    climatisation: d.climatisation,
    internet: d.internet,
    visiteVirtuelle: d.visite_virtuelle,
    immeubleId: d.immeuble_id || undefined,
    photos: d.photos || [],
    panorama360Url: d.panorama_360_url || undefined,
    panoramas: d.panoramas || [],
    maquette3dUrl: d.maquette_3d_url ?? undefined,
    equipements: Array.isArray(d.equipements) ? d.equipements : undefined,
    ...lireGps(d),
    gele: d.gele === true,
    geleLe: d.gele_le ?? null,
    gelePar: d.gele_par ?? null,
    contact: { whatsapp: d.whatsapp, telephone: d.telephone },
  };
}

// Geler (cacher du site public) ou degeler une maison / un appartement.
// Le degel est reserve a l'administrateur principal (regle de la base).
export async function gelerMaison(id: string, gele: boolean) {
  const { data, error } = await supabase.from("maisons").update({ gele }).eq("id", id).select("id");
  if (error && /gele/.test(error.message) && /column|colonne|schema cache/i.test(error.message)) {
    throw new Error("Exécutez d'abord la migration 20261224_gel_maisons.sql dans Supabase (SQL Editor).");
  }
  if (error && /DEGEL_PRINCIPAL/.test(error.message)) throw new Error("Seul l'administrateur principal peut dégeler ce bien.");
  if (error) throw new Error(error.message);
  if (!data || data.length === 0) throw new Error("Action refusée : votre compte n'a pas la permission de modifier ce bien.");
  rafraichirSitePublic();
}

export async function getMaisons(): Promise<Maison[]> {
  const { data, error } = await supabase.from("maisons").select("*").order("created_at", { ascending: false });
  if (error || !data) return [];
  return data.map(dbVersMaison);
}

export async function getMaisonParId(id: string): Promise<Maison | undefined> {
  const { data, error } = await supabase.from("maisons").select("*").eq("id", id).single();
  if (error || !data) return undefined;
  return dbVersMaison(data);
}

export async function sauvegarderMaison(maison: Maison) {
  const { error } = await supabase.from("maisons").upsert(maisonVersDb(maison));
  if (error) throw new Error(messageErreurBase(error, "la maison"));
  rafraichirSitePublic();
}

export async function supprimerMaison(id: string) {
  const { data, error } = await supabase.from("maisons").delete().eq("id", id).select("id");
  if (error && /LIMITE_SUPPRESSIONS/.test(error.message)) throw new Error("LIMITE_SUPPRESSIONS");
  if (error) throw new Error(messageErreurBase(error, "la maison").replace("d'enregistrer", "de supprimer"));
  if (!data || data.length === 0) throw new Error("Suppression refusee : votre compte n'a pas la permission de supprimer cet element, ou il n'existe plus.");
  rafraichirSitePublic();
}

export async function getMaisonsParImmeuble(immeubleId: string): Promise<Maison[]> {
  const { data, error } = await supabase.from("maisons").select("*").eq("immeuble_id", immeubleId);
  if (error || !data) return [];
  return data.map(dbVersMaison);
}

function hotelVersDb(h: Hotel) {
  return {
    id: h.id,
    titre: h.titre,
    description: h.description,
    prix_par_nuit: h.prixParNuit,
    statut: h.statut,
    pays: h.localisation.pays,
    province: h.localisation.province,
    ville: h.localisation.ville,
    quartier: h.localisation.quartier || null,
    etoiles: h.etoiles,
    wifi: h.wifi,
    parking: h.parking,
    piscine: h.piscine,
    salle_de_sport: h.salleDeSport,
    restaurant: h.restaurant,
    petit_dejeuner_inclus: h.petitDejeunerInclus,
    climatisation: h.climatisation,
    visite_virtuelle: h.visiteVirtuelle,
    photos: h.photos,
    panorama_360_url: h.panorama360Url || null,
    panoramas: h.panoramas || [],
    extras: h.extras || [],
    ...colonneEquipements(h.equipements),
    ...colonnesGps(h),
    whatsapp: h.contact.whatsapp,
    telephone: h.contact.telephone,
  };
}

function dbVersHotel(d: any): Hotel {
  return {
    id: d.id,
    titre: d.titre,
    description: d.description,
    prixParNuit: Number(d.prix_par_nuit),
    statut: d.statut,
    localisation: { pays: d.pays, province: d.province, ville: d.ville, quartier: d.quartier || undefined },
    etoiles: d.etoiles,
    wifi: d.wifi,
    parking: d.parking,
    piscine: d.piscine,
    salleDeSport: d.salle_de_sport,
    restaurant: d.restaurant,
    petitDejeunerInclus: d.petit_dejeuner_inclus,
    climatisation: d.climatisation,
    visiteVirtuelle: d.visite_virtuelle,
    photos: d.photos || [],
    panorama360Url: d.panorama_360_url || undefined,
    panoramas: d.panoramas || [],
    extras: d.extras || [],
    equipements: Array.isArray(d.equipements) ? d.equipements : undefined,
    ...lireGps(d),
    contact: { whatsapp: d.whatsapp, telephone: d.telephone },
  };
}

export async function getHotels(): Promise<Hotel[]> {
  const { data, error } = await supabase.from("hotels").select("*").order("created_at", { ascending: false });
  if (error || !data) return [];
  return data.map(dbVersHotel);
}

export async function getHotelParId(id: string): Promise<Hotel | undefined> {
  const { data, error } = await supabase.from("hotels").select("*").eq("id", id).single();
  if (error || !data) return undefined;
  return dbVersHotel(data);
}

export async function sauvegarderHotel(hotel: Hotel) {
  const { error } = await supabase.from("hotels").upsert(hotelVersDb(hotel));
  if (error) throw new Error(messageErreurBase(error, "l'hotel"));
  rafraichirSitePublic();
}

export async function supprimerHotel(id: string) {
  const { data, error } = await supabase.from("hotels").delete().eq("id", id).select("id");
  if (error) throw new Error(messageErreurBase(error, "l'hotel").replace("d'enregistrer", "de supprimer"));
  if (!data || data.length === 0) throw new Error("Suppression refusee : votre compte n'a pas la permission de supprimer cet element, ou il n'existe plus.");
  rafraichirSitePublic();
}

function salleVersDb(s: Salle) {
  return {
    id: s.id,
    titre: s.titre,
    description: s.description,
    prix: s.prix,
    statut: s.statut,
    pays: s.localisation.pays,
    province: s.localisation.province,
    ville: s.localisation.ville,
    quartier: s.localisation.quartier || null,
    capacite: s.capacite,
    superficie: s.superficie,
    evenements_acceptes: s.evenementsAcceptes,
    parking: s.parking,
    climatisation: s.climatisation,
    sonorisation: s.sonorisation,
    eclairage_evenementiel: s.eclairageEvenementiel,
    cuisine: s.cuisine,
    wifi: s.wifi,
    visite_virtuelle: s.visiteVirtuelle,
    photos: s.photos,
    panorama_360_url: s.panorama360Url || null,
    panoramas: s.panoramas || [],
    ...colonneMaquette3d(s.maquette3dUrl),
    extras: s.extras || [],
    ...colonneEquipements(s.equipements),
    ...colonnesGps(s),
    ...colonnesRestauration(s),
    whatsapp: s.contact.whatsapp,
    telephone: s.contact.telephone,
  };
}

function dbVersSalle(d: any): Salle {
  return {
    id: d.id,
    titre: d.titre,
    description: d.description,
    prix: Number(d.prix),
    statut: d.statut,
    localisation: { pays: d.pays, province: d.province, ville: d.ville, quartier: d.quartier || undefined },
    capacite: d.capacite,
    superficie: Number(d.superficie),
    evenementsAcceptes: d.evenements_acceptes || [],
    parking: d.parking,
    climatisation: d.climatisation,
    sonorisation: d.sonorisation,
    eclairageEvenementiel: d.eclairage_evenementiel,
    cuisine: d.cuisine,
    wifi: d.wifi,
    visiteVirtuelle: d.visite_virtuelle,
    photos: d.photos || [],
    panorama360Url: d.panorama_360_url || undefined,
    panoramas: d.panoramas || [],
    maquette3dUrl: d.maquette_3d_url ?? undefined,
    extras: d.extras || [],
    equipements: Array.isArray(d.equipements) ? d.equipements : undefined,
    ...lireGps(d),
    nourriture: lireRestauration(d.nourriture),
    boissons: lireRestauration(d.boissons),
    contact: { whatsapp: d.whatsapp, telephone: d.telephone },
  };
}

export async function getSalles(): Promise<Salle[]> {
  const { data, error } = await supabase.from("salles").select("*").order("created_at", { ascending: false });
  if (error || !data) return [];
  return data.map(dbVersSalle);
}

export async function getSalleParId(id: string): Promise<Salle | undefined> {
  const { data, error } = await supabase.from("salles").select("*").eq("id", id).single();
  if (error || !data) return undefined;
  return dbVersSalle(data);
}

export async function sauvegarderSalle(salle: Salle) {
  const { error } = await supabase.from("salles").upsert(salleVersDb(salle));
  if (error) throw new Error(messageErreurBase(error, "la salle"));
  rafraichirSitePublic();
}

export async function supprimerSalle(id: string) {
  const { data, error } = await supabase.from("salles").delete().eq("id", id).select("id");
  if (error) throw new Error(messageErreurBase(error, "la salle").replace("d'enregistrer", "de supprimer"));
  if (!data || data.length === 0) throw new Error("Suppression refusee : votre compte n'a pas la permission de supprimer cet element, ou il n'existe plus.");
  rafraichirSitePublic();
}

export async function getSocietes(): Promise<Societe[]> {
  const { data, error } = await supabase.from("societes").select("*").order("created_at", { ascending: false });
  if (error || !data) return [];
  return data.map((d: any) => ({
    id: d.id, nom: d.nom, description: d.description, logoUrl: d.logo_url || "",
    whatsapp: d.whatsapp, telephone: d.telephone,
  }));
}

export async function getSocieteParId(id: string): Promise<Societe | undefined> {
  const { data, error } = await supabase.from("societes").select("*").eq("id", id).single();
  if (error || !data) return undefined;
  return { id: data.id, nom: data.nom, description: data.description, logoUrl: data.logo_url || "", whatsapp: data.whatsapp, telephone: data.telephone };
}

export async function sauvegarderSociete(societe: Societe) {
  const { error } = await supabase.from("societes").upsert({
    id: societe.id, nom: societe.nom, description: societe.description,
    logo_url: societe.logoUrl, whatsapp: societe.whatsapp, telephone: societe.telephone,
  });
  if (error) throw new Error(messageErreurBase(error, "la societe"));
  rafraichirSitePublic();
}

export async function supprimerSociete(id: string) {
  const { data, error } = await supabase.from("societes").delete().eq("id", id).select("id");
  if (error) throw new Error(messageErreurBase(error, "le partenaire").replace("d'enregistrer", "de supprimer"));
  if (!data || data.length === 0) throw new Error("Suppression refusee : votre compte n'a pas la permission de supprimer cet element, ou il n'existe plus.");
  rafraichirSitePublic();
}

function dbVersImmeuble(d: any): Immeuble {
  return {
    id: d.id, societeId: d.societe_id, nom: d.nom, description: d.description,
    localisation: { pays: d.pays, province: d.province, ville: d.ville, quartier: d.quartier || undefined },
    photos: d.photos || [],
    maquette3dUrl: d.maquette_3d_url ?? undefined,
    reperesMaquette: d.reperes_maquette ?? undefined,
    chantier: d.chantier ?? undefined,
  };
}

export async function getImmeubles(): Promise<Immeuble[]> {
  const { data, error } = await supabase.from("immeubles").select("*").order("created_at", { ascending: false });
  if (error || !data) return [];
  return data.map(dbVersImmeuble);
}

export async function getImmeublesParSociete(societeId: string): Promise<Immeuble[]> {
  const { data, error } = await supabase.from("immeubles").select("*").eq("societe_id", societeId).order("created_at", { ascending: false });
  if (error || !data) return [];
  return data.map(dbVersImmeuble);
}

export async function getImmeubleParId(id: string): Promise<Immeuble | undefined> {
  const { data, error } = await supabase.from("immeubles").select("*").eq("id", id).single();
  if (error || !data) return undefined;
  return dbVersImmeuble(data);
}

export async function sauvegarderImmeuble(immeuble: Immeuble) {
  const { error } = await supabase.from("immeubles").upsert({
    id: immeuble.id, societe_id: immeuble.societeId, nom: immeuble.nom, description: immeuble.description,
    pays: immeuble.localisation.pays, province: immeuble.localisation.province,
    ville: immeuble.localisation.ville, quartier: immeuble.localisation.quartier || null,
    photos: immeuble.photos,
    // Colonnes de la migration 20261018_immeubles_maquettes.sql : envoyees seulement si renseignees,
    // pour que les immeubles s'enregistrent meme avant la migration.
    ...colonneMaquette3d(immeuble.maquette3dUrl),
    ...(immeuble.reperesMaquette === undefined ? {} : { reperes_maquette: immeuble.reperesMaquette }),
    ...(immeuble.chantier === undefined ? {} : { chantier: immeuble.chantier }),
  });
  if (error) {
    if (immeuble.chantier !== undefined && /chantier/.test(error.message)) {
      throw new Error("Exécutez d'abord la migration 20261217_suivi_chantier.sql dans Supabase (SQL Editor).");
    }
    throw new Error(messageErreurBase(error, "l'immeuble"));
  }
  rafraichirSitePublic();
}

export async function supprimerImmeuble(id: string) {
  const { data, error } = await supabase.from("immeubles").delete().eq("id", id).select("id");
  if (error) throw new Error(messageErreurBase(error, "l'immeuble").replace("d'enregistrer", "de supprimer"));
  if (!data || data.length === 0) throw new Error("Suppression refusee : votre compte n'a pas la permission de supprimer cet element, ou il n'existe plus.");
  rafraichirSitePublic();
}

const parametresParDefaut: ParametresSite = {
  nomSite: "Horizon 360",
  description: "Visitez des biens a distance, en immersion totale.",
  email: "contact@hrz360.com",
  telephone: "+15145550000",
  whatsapp: "15145550000",
  adresse: "Montreal, Quebec, Canada",
  texteAPropos: "Horizon 360 est une plateforme specialisee dans les visites virtuelles immersives.",
  imageAccueilUrl: "",
  imagesDiaporama: [],
  imageMaisonsUrl: "",
  imagesDiaporamaMaisons: [],
  imageHotelsUrl: "",
  imagesDiaporamaHotels: [],
  imageSallesUrl: "",
  imagesDiaporamaSalles: [],
  couleurBoutonMaisons: "#2563eb",
  couleurBoutonHotels: "#2563eb",
  couleurBoutonSalles: "#2563eb",
};

export async function getParametres(): Promise<ParametresSite> {
  const { data, error } = await supabase.from("parametres_site").select("*").eq("id", 1).single();
  if (error || !data) return parametresParDefaut;
  return {
    nomSite: data.nom_site || parametresParDefaut.nomSite,
    description: data.description || parametresParDefaut.description,
    email: data.email || parametresParDefaut.email,
    telephone: data.telephone || parametresParDefaut.telephone,
    whatsapp: data.whatsapp || parametresParDefaut.whatsapp,
    adresse: data.adresse || parametresParDefaut.adresse,
    texteAPropos: data.texte_a_propos || parametresParDefaut.texteAPropos,
    imageAccueilUrl: data.image_accueil_url || "",
    imagesDiaporama: data.images_diaporama || [],
    imageMaisonsUrl: data.image_maisons_url || "",
    imagesDiaporamaMaisons: data.images_diaporama_maisons || [],
    imageHotelsUrl: data.image_hotels_url || "",
    imagesDiaporamaHotels: data.images_diaporama_hotels || [],
    imageSallesUrl: data.image_salles_url || "",
    imagesDiaporamaSalles: data.images_diaporama_salles || [],
    couleurBoutonMaisons: data.couleur_bouton_maisons || "#2563eb",
    couleurBoutonHotels: data.couleur_bouton_hotels || "#2563eb",
    couleurBoutonSalles: data.couleur_bouton_salles || "#2563eb",
    fondsPages: lireFondsPages(data.fonds_pages),
  };
}

// Colonne fonds_pages (migration 20261209_fonds_pages.sql) : { page: [{ url, legende, lien }] }.
function lireFondsPages(v: unknown): Record<string, ImageFond[]> | undefined {
  if (!v || typeof v !== "object" || Array.isArray(v)) return undefined;
  const resultat: Record<string, ImageFond[]> = {};
  for (const [page, liste] of Object.entries(v as Record<string, unknown>)) {
    if (!Array.isArray(liste)) continue;
    resultat[page] = liste
      .filter((i): i is Record<string, unknown> => !!i && typeof i === "object" && typeof (i as Record<string, unknown>).url === "string")
      .map((i) => ({
        url: i.url as string,
        legende: typeof i.legende === "string" && i.legende ? i.legende : undefined,
        lien: typeof i.lien === "string" && i.lien ? i.lien : undefined,
      }));
  }
  return resultat;
}

// Theme du site (lib/themes.ts). Colonne ajoutee par 20261208_themes.sql : tant qu'elle
// n'existe pas, le theme clair par defaut est utilise.
export async function getTheme(): Promise<string> {
  try {
    const { data, error } = await supabase.from("parametres_site").select("theme").eq("id", 1).single();
    if (error || !data) return THEME_PAR_DEFAUT;
    return themeValide(data.theme);
  } catch {
    return THEME_PAR_DEFAUT;
  }
}

// Reglages lus a chaque page par app/layout.tsx : theme et interrupteurs du site.
// « select * » : fonctionne meme si une colonne recente n'existe pas encore.
export interface ReglagesSite {
  theme: string;
  hotelsVisibles: boolean;
}

export async function getReglagesSite(): Promise<ReglagesSite> {
  try {
    const { data, error } = await supabase.from("parametres_site").select("*").eq("id", 1).single();
    if (error || !data) return { theme: THEME_PAR_DEFAUT, hotelsVisibles: false };
    return { theme: themeValide(data.theme), hotelsVisibles: data.hotels_visibles === true };
  } catch {
    return { theme: THEME_PAR_DEFAUT, hotelsVisibles: false };
  }
}

// Admin principal : affiche ou masque la section Hotels pour les visiteurs.
export async function sauvegarderHotelsVisibles(visibles: boolean) {
  const { error } = await supabase.from("parametres_site").update({ hotels_visibles: visibles }).eq("id", 1);
  if (error) {
    if (/hotels_visibles/.test(error.message)) {
      throw new Error("Appliquez d'abord la migration 20261211_hotels_visibles.sql dans Supabase (SQL Editor).");
    }
    throw new Error(messageErreurBase(error, "la section Hotels"));
  }
  rafraichirSitePublic();
}

export async function sauvegarderTheme(theme: string) {
  const { error } = await supabase.from("parametres_site").update({ theme: themeValide(theme) }).eq("id", 1);
  if (error) {
    if (/theme/.test(error.message) && /column|colonne/i.test(error.message)) {
      throw new Error("Appliquez d'abord la migration 20261208_themes.sql dans Supabase (SQL Editor).");
    }
    throw new Error(messageErreurBase(error, "le theme"));
  }
  rafraichirSitePublic();
}

export async function sauvegarderParametres(parametres: ParametresSite) {
  const { error } = await supabase.from("parametres_site").upsert({
    id: 1,
    nom_site: parametres.nomSite,
    description: parametres.description,
    email: parametres.email,
    telephone: parametres.telephone,
    whatsapp: parametres.whatsapp,
    adresse: parametres.adresse,
    texte_a_propos: parametres.texteAPropos,
    image_accueil_url: parametres.imageAccueilUrl,
    images_diaporama: parametres.imagesDiaporama,
    image_maisons_url: parametres.imageMaisonsUrl,
    images_diaporama_maisons: parametres.imagesDiaporamaMaisons,
    image_hotels_url: parametres.imageHotelsUrl,
    images_diaporama_hotels: parametres.imagesDiaporamaHotels,
    image_salles_url: parametres.imageSallesUrl,
    images_diaporama_salles: parametres.imagesDiaporamaSalles,
    couleur_bouton_maisons: parametres.couleurBoutonMaisons,
    couleur_bouton_hotels: parametres.couleurBoutonHotels,
    couleur_bouton_salles: parametres.couleurBoutonSalles,
    ...(parametres.fondsPages !== undefined ? { fonds_pages: parametres.fondsPages } : {}),
  });
  if (error) {
    if (/fonds_pages/.test(error.message)) {
      throw new Error("Appliquez d'abord la migration 20261209_fonds_pages.sql dans Supabase (SQL Editor) pour enregistrer les fonds des pages.");
    }
    throw new Error(messageErreurBase(error, "les parametres"));
  }
  rafraichirSitePublic();
}

export interface MessageContact {
  id: string;
  nom: string;
  email: string;
  telephone: string;
  message: string;
  bienId?: string;
  lu: boolean;
}

export async function envoyerMessageContact(msg: { nom: string; email: string; telephone: string; message: string; bienId?: string }) {
  const { error } = await supabase.from("messages_contact").insert({
    id: Date.now().toString(),
    nom: msg.nom,
    email: msg.email,
    telephone: msg.telephone,
    message: msg.message,
    bien_id: msg.bienId || null,
    lu: false,
  });
  if (error) throw new Error(error.message);
}

export async function getMessagesContact(): Promise<MessageContact[]> {
  const { data, error } = await supabase.from("messages_contact").select("*").order("created_at", { ascending: false });
  if (error || !data) return [];
  return data.map((d: any) => ({
    id: d.id, nom: d.nom, email: d.email, telephone: d.telephone,
    message: d.message, bienId: d.bien_id || undefined, lu: d.lu,
  }));
}

export async function marquerMessageLu(id: string) {
  await supabase.from("messages_contact").update({ lu: true }).eq("id", id);
}

export async function supprimerMessageContact(id: string) {
  await supabase.from("messages_contact").delete().eq("id", id);
}

export interface Reservation {
  id: string;
  typeBien: "salle" | "hotel";
  bienId: string;
  chambreId?: string;
  nomClient: string;
  emailClient: string;
  telephoneClient: string;
  dateDebut: string;
  dateFin: string;
  creneau?: string;
  statut: "en_attente" | "confirmee" | "refusee";
  message: string;
  montant?: number;
  stripeSessionId?: string;
  extras?: ExtraChoisi[];
  nombrePersonnes?: number;
}

function reservationVersDb(r: Omit<Reservation, "id" | "statut">, statut: Reservation["statut"] = "en_attente") {
  return {
    id: Date.now().toString(),
    type_bien: r.typeBien,
    bien_id: r.bienId,
    chambre_id: r.chambreId || null,
    nom_client: r.nomClient,
    email_client: r.emailClient,
    telephone_client: r.telephoneClient,
    date_debut: r.dateDebut,
    date_fin: r.dateFin,
    creneau: r.creneau || null,
    statut,
    message: r.message,
    montant: r.montant ?? null,
    stripe_session_id: r.stripeSessionId || null,
    extras: r.extras || [],
    nombre_personnes: r.nombrePersonnes ?? null,
  };
}

export function dbVersReservation(d: any): Reservation {
  return {
    id: d.id,
    typeBien: d.type_bien,
    bienId: d.bien_id,
    chambreId: d.chambre_id || undefined,
    nomClient: d.nom_client,
    emailClient: d.email_client,
    telephoneClient: d.telephone_client,
    dateDebut: d.date_debut,
    dateFin: d.date_fin,
    creneau: d.creneau || undefined,
    statut: d.statut,
    message: d.message,
    montant: d.montant != null ? Number(d.montant) : undefined,
    stripeSessionId: d.stripe_session_id || undefined,
    extras: d.extras || [],
    nombrePersonnes: d.nombre_personnes ?? undefined,
  };
}

export async function creerReservation(r: Omit<Reservation, "id" | "statut">) {
  const ligne = reservationVersDb(r);
  const { error } = await supabase.from("reservations").insert(ligne);
  if (error) throw new Error(error.message);
  // Notification « nouvelle reservation » aux administrateurs (navigateur uniquement).
  if (typeof window !== "undefined") signalerEvenement({ type: "nouvelle_reservation", id: ligne.id });
}

// Utilisee uniquement par le webhook Stripe : insere directement une reservation "confirmee"
// une fois le paiement reussi verifie (jamais appelee suite a une simple demande du client).
export async function creerReservationPayee(r: Omit<Reservation, "id" | "statut">) {
  const { error } = await supabase.from("reservations").insert(reservationVersDb(r, "confirmee"));
  if (error) throw new Error(error.message);
}

// Stripe peut renvoyer le meme evenement de paiement plusieurs fois (retries, plusieurs
// "stripe listen" en local, etc.) : cette fonction permet au webhook de verifier qu'une
// reservation n'a pas deja ete creee pour cette session avant d'en inserer une nouvelle.
export async function getReservationParStripeSessionId(stripeSessionId: string): Promise<Reservation | undefined> {
  const { data, error } = await supabase.from("reservations").select("*").eq("stripe_session_id", stripeSessionId).maybeSingle();
  if (error || !data) return undefined;
  return dbVersReservation(data);
}

export async function getReservationParId(id: string): Promise<Reservation | undefined> {
  const { data, error } = await supabase.from("reservations").select("*").eq("id", id).maybeSingle();
  if (error || !data) return undefined;
  return dbVersReservation(data);
}

export async function getReservationsParBien(bienId: string): Promise<Reservation[]> {
  const { data, error } = await supabase.from("reservations").select("*").eq("bien_id", bienId).eq("statut", "confirmee");
  if (error || !data) return [];
  return data.map(dbVersReservation);
}

export async function getReservationsParEmail(email: string): Promise<Reservation[]> {
  const { data, error } = await supabase.from("reservations").select("*").eq("email_client", email).order("created_at", { ascending: false });
  if (error || !data) return [];
  return data.map(dbVersReservation);
}

export async function getToutesReservations(): Promise<Reservation[]> {
  const { data, error } = await supabase.from("reservations").select("*").order("created_at", { ascending: false });
  if (error || !data) return [];
  return data.map(dbVersReservation);
}

export async function changerStatutReservation(id: string, statut: "confirmee" | "refusee") {
  await supabase.from("reservations").update({ statut }).eq("id", id);
}

export async function supprimerReservation(id: string) {
  await supabase.from("reservations").delete().eq("id", id);
}

export type TypeLit = "" | "queen" | "king" | "jumeaux";

export interface ChambreHotel {
  id: string;
  hotelId: string;
  nom: string;
  description: string;
  prixParNuit: number;
  capacite: number;
  statut: "disponible" | "loue" | "vendu" | "indisponible";
  photos: string[];
  panorama360Url?: string;
  panoramas?: Panorama360[];
  visiteVirtuelle: boolean;
  typeLit: TypeLit;
  estSuite: boolean;
  sallesDeBain: number;
  climatisation: boolean;
  // Options que le client peut ajouter en reservant cette chambre (petit-dejeuner, piscine, kayak...).
  extras: Extra[];
}

function chambreVersDb(c: ChambreHotel) {
  return {
    id: c.id,
    hotel_id: c.hotelId,
    nom: c.nom,
    description: c.description,
    prix_par_nuit: c.prixParNuit,
    capacite: c.capacite,
    statut: c.statut,
    photos: c.photos,
    panorama_360_url: c.panorama360Url || null,
    panoramas: c.panoramas || [],
    visite_virtuelle: c.visiteVirtuelle,
    type_lit: c.typeLit || null,
    est_suite: c.estSuite,
    salles_de_bain: c.sallesDeBain,
    climatisation: c.climatisation,
    extras: c.extras || [],
  };
}

function dbVersChambre(d: any): ChambreHotel {
  return {
    id: d.id,
    hotelId: d.hotel_id,
    nom: d.nom,
    description: d.description,
    prixParNuit: Number(d.prix_par_nuit),
    capacite: d.capacite,
    statut: d.statut,
    photos: d.photos || [],
    panorama360Url: d.panorama_360_url || undefined,
    panoramas: d.panoramas || [],
    visiteVirtuelle: d.visite_virtuelle,
    typeLit: d.type_lit || "",
    estSuite: d.est_suite || false,
    sallesDeBain: d.salles_de_bain || 1,
    climatisation: d.climatisation || false,
    extras: d.extras || [],
  };
}

export async function getChambresParHotel(hotelId: string): Promise<ChambreHotel[]> {
  const { data, error } = await supabase.from("chambres").select("*").eq("hotel_id", hotelId).order("created_at", { ascending: false });
  if (error || !data) return [];
  return data.map(dbVersChambre);
}

export async function getToutesLesChambres(): Promise<ChambreHotel[]> {
  const { data, error } = await supabase.from("chambres").select("*").order("created_at", { ascending: false });
  if (error || !data) return [];
  return data.map(dbVersChambre);
}

export async function getChambreParId(id: string): Promise<ChambreHotel | undefined> {
  const { data, error } = await supabase.from("chambres").select("*").eq("id", id).single();
  if (error || !data) return undefined;
  return dbVersChambre(data);
}

export async function sauvegarderChambre(chambre: ChambreHotel) {
  const { error } = await supabase.from("chambres").upsert(chambreVersDb(chambre));
  if (error) throw new Error(messageErreurBase(error, "la chambre"));
  rafraichirSitePublic();
}

export async function supprimerChambre(id: string) {
  const { data, error } = await supabase.from("chambres").delete().eq("id", id).select("id");
  if (error) throw new Error(messageErreurBase(error, "la chambre").replace("d'enregistrer", "de supprimer"));
  if (!data || data.length === 0) throw new Error("Suppression refusee : votre compte n'a pas la permission de supprimer cet element, ou il n'existe plus.");
  rafraichirSitePublic();
}

export interface HotelPartenaireApi {
  id: string;
  hotelId: string;
  nomSystemePms: string;
  urlApi: string;
  cleApi: string;
  actif: boolean;
}

function partenaireApiVersDb(p: HotelPartenaireApi) {
  return {
    id: p.id,
    hotel_id: p.hotelId,
    nom_systeme_pms: p.nomSystemePms,
    url_api: p.urlApi,
    cle_api: p.cleApi,
    actif: p.actif,
  };
}

function dbVersPartenaireApi(d: any): HotelPartenaireApi {
  return {
    id: d.id,
    hotelId: d.hotel_id,
    nomSystemePms: d.nom_systeme_pms || "",
    urlApi: d.url_api || "",
    cleApi: d.cle_api || "",
    actif: d.actif || false,
  };
}

export async function getPartenaireApiParHotel(hotelId: string): Promise<HotelPartenaireApi | undefined> {
  const { data, error } = await supabase.from("hotels_partenaires_api").select("*").eq("hotel_id", hotelId).maybeSingle();
  if (error || !data) return undefined;
  return dbVersPartenaireApi(data);
}

export async function sauvegarderPartenaireApi(partenaire: HotelPartenaireApi) {
  const { error } = await supabase.from("hotels_partenaires_api").upsert(partenaireApiVersDb(partenaire));
  if (error) throw new Error(messageErreurBase(error, "la connexion PMS"));
}

export type SourceVisite = "site" | "application";

export interface Visite {
  id: string;
  page: string;
  pays?: string;
  ville?: string;
  // Absente pour les visites enregistrees avant la migration 20261017_maquettes_3d.sql.
  source?: SourceVisite;
  // Cle pour compter les visiteurs uniques : identifiant anonyme de l appareil, ou a defaut
  // (visites anciennes) l adresse IP. Jamais affichee.
  visiteur: string;
  createdAt: string;
}

export async function enregistrerVisite(donnees: { page: string; pays?: string; ville?: string; ip?: string; source?: SourceVisite; visiteur?: string }) {
  const ligne = {
    id: Date.now().toString() + "-" + Math.random().toString(36).slice(2, 8),
    page: donnees.page,
    pays: donnees.pays || null,
    ville: donnees.ville || null,
    ip: donnees.ip || null,
  };
  let { error } = await supabase.from("visites").insert({ ...ligne, source: donnees.source || null, visiteur_id: donnees.visiteur || null });
  // Colonnes "source" / "visiteur_id" pas encore creees (migration non appliquee) : on enregistre sans elles.
  if (error?.code === "PGRST204") ({ error } = await supabase.from("visites").insert(ligne));
  if (error) throw new Error(error.message);
}

// Visites entre deux dates (incluses). Lues par paquets de 1000 : Supabase n'en renvoie
// pas plus en une fois, sinon les statistiques seraient fausses au-dela de 1000 visites.
export async function getVisites(depuis: Date, jusqua: Date = new Date()): Promise<Visite[]> {
  const PAQUET = 1000;
  const MAXIMUM = 200000;
  let colonnes = "id, page, pays, ville, ip, source, visiteur_id, created_at";
  const resultat: Visite[] = [];

  for (let debut = 0; debut < MAXIMUM; debut += PAQUET) {
    const { data, error } = await supabase
      .from("visites")
      .select(colonnes)
      .gte("created_at", depuis.toISOString())
      .lte("created_at", jusqua.toISOString())
      .order("created_at", { ascending: false })
      .range(debut, debut + PAQUET - 1);
    // Colonnes "source" / "visiteur_id" pas encore creees : on relit sans elles.
    if (error && colonnes.includes("visiteur_id") && (error.code === "42703" || /source|visiteur_id/.test(error.message))) {
      colonnes = "id, page, pays, ville, ip, created_at";
      debut -= PAQUET;
      continue;
    }
    if (error || !data) break;
    for (const d of data as any[]) {
      resultat.push({
        id: d.id,
        page: d.page,
        pays: normaliserPays(d.pays) || undefined,
        ville: d.ville || undefined,
        source: d.source === "application" || d.source === "site" ? d.source : undefined,
        visiteur: d.visiteur_id || (d.ip ? "ip:" + d.ip : "visite:" + d.id),
        createdAt: d.created_at,
      });
    }
    if (data.length < PAQUET) break;
  }
  return resultat;
}