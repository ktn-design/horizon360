"use client";

// Controle par l'administrateur principal : demandes de suppression et capacite Supabase.
// Regles imposees par la base : supabase/migrations/20261215_controle_principal.sql.
import { supabase } from "./supabase";
import { supprimerChambre, supprimerHotel, supprimerImmeuble, supprimerMaison, supprimerSociete } from "./store";

export type TypeElement = "hotel" | "chambre" | "societe" | "immeuble" | "maison";

export const NOMS_ELEMENTS: Record<TypeElement, string> = {
  hotel: "Hôtel",
  chambre: "Chambre",
  societe: "Partenaire",
  immeuble: "Immeuble",
  maison: "Maison / appartement",
};

export interface DemandeSuppression {
  id: string;
  type: TypeElement;
  elementId: string;
  elementNom: string;
  parentId: string | null;
  motif: string;
  demandeurEmail: string | null;
  statut: "en_attente" | "approuvee" | "refusee";
  reponse: string | null;
  createdAt: string;
  traiteeAt: string | null;
  traiteePar: string | null;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function depuisDb(d: any): DemandeSuppression {
  return {
    id: d.id,
    type: d.type_element,
    elementId: d.element_id,
    elementNom: d.element_nom,
    parentId: d.parent_id,
    motif: d.motif,
    demandeurEmail: d.demandeur_email,
    statut: d.statut,
    reponse: d.reponse,
    createdAt: d.created_at,
    traiteeAt: d.traitee_at,
    traiteePar: d.traitee_par,
  };
}

function erreurControle(e: { message?: string; code?: string } | null): Error {
  const m = e?.message || "";
  if (/demandes_suppression|capacite_site/.test(m) && /does not exist|n'existe pas|schema cache/i.test(m)) {
    return new Error("Exécutez d'abord la migration 20261215_controle_principal.sql dans Supabase (SQL Editor).");
  }
  if (e?.code === "23505") return new Error("Une demande de suppression est déjà en attente pour cet élément.");
  return new Error(m || "Erreur inconnue");
}

// Administrateur secondaire : demande au principal de supprimer un element.
export async function demanderSuppression(params: { type: TypeElement; id: string; nom: string; parentId?: string; motif: string }) {
  const { data: session } = await supabase.auth.getSession();
  const { error } = await supabase.from("demandes_suppression").insert({
    type_element: params.type,
    element_id: params.id,
    element_nom: params.nom.slice(0, 200),
    parent_id: params.parentId || null,
    motif: params.motif.trim().slice(0, 500),
    demandeur_email: session.session?.user.email || null,
  });
  if (error) throw erreurControle(error);
}

// Pour les pages de l'admin : demande le motif puis envoie la demande. Renvoie un message a afficher.
export async function proposerDemandeSuppression(params: { type: TypeElement; id: string; nom: string; parentId?: string; raison?: string }): Promise<string | null> {
  const motif = prompt(
    (params.raison ? params.raison + "\n\n" : "") +
      "La suppression doit être validée par l'administrateur principal.\nIndiquez la raison de la suppression (elle lui sera transmise) :"
  );
  if (motif === null) return null;
  await demanderSuppression({ ...params, motif });
  return "Demande envoyée : l'administrateur principal doit valider la suppression de « " + params.nom + " ».";
}

export async function getDemandesSuppression(): Promise<DemandeSuppression[]> {
  const { data, error } = await supabase.from("demandes_suppression").select("*").order("created_at", { ascending: false }).limit(200);
  if (error) throw erreurControle(error);
  return (data || []).map(depuisDb);
}

export async function compterDemandesEnAttente(): Promise<number> {
  const { count, error } = await supabase.from("demandes_suppression").select("id", { count: "exact", head: true }).eq("statut", "en_attente");
  return error ? 0 : count || 0;
}

const SUPPRESSIONS: Record<TypeElement, (id: string) => Promise<void>> = {
  hotel: supprimerHotel,
  chambre: supprimerChambre,
  societe: supprimerSociete,
  immeuble: supprimerImmeuble,
  maison: supprimerMaison,
};

// Administrateur principal : approuver (supprime l'element) ou refuser.
export async function traiterDemande(demande: DemandeSuppression, approuver: boolean, reponse?: string) {
  if (approuver) {
    try {
      await SUPPRESSIONS[demande.type](demande.elementId);
    } catch (e) {
      // Deja supprime entre-temps : la demande peut quand meme etre close.
      if (!/n'existe plus/.test((e as Error).message)) throw e;
    }
  }
  const { data: session } = await supabase.auth.getSession();
  const { error } = await supabase
    .from("demandes_suppression")
    .update({
      statut: approuver ? "approuvee" : "refusee",
      reponse: reponse?.trim() || null,
      traitee_at: new Date().toISOString(),
      traitee_par: session.session?.user.email || null,
    })
    .eq("id", demande.id);
  if (error) throw erreurControle(error);
}

export interface CapaciteSite {
  base_octets: number;
  stockage: { espace: string; octets: number; fichiers: number }[];
  comptes: number;
  comptes_actifs_30j: number;
  tables: { nom: string; octets: number; lignes: number }[];
}

export async function getCapacite(): Promise<CapaciteSite> {
  const { data, error } = await supabase.rpc("capacite_site");
  if (error) throw erreurControle(error);
  return data as CapaciteSite;
}

export function tailleLisible(octets: number): string {
  if (octets < 1024 * 1024) return Math.round(octets / 1024) + " Ko";
  if (octets < 1024 * 1024 * 1024) return (octets / (1024 * 1024)).toFixed(1).replace(".", ",") + " Mo";
  return (octets / (1024 * 1024 * 1024)).toFixed(2).replace(".", ",") + " Go";
}

// Limites des forfaits Supabase (a verifier sur supabase.com/pricing si elles changent).
export const FORFAITS = {
  gratuit: { nom: "Gratuit (Free)", base: 500 * 1024 * 1024, stockage: 1024 * 1024 * 1024, comptes: 50000 },
  pro: { nom: "Pro", base: 8 * 1024 * 1024 * 1024, stockage: 100 * 1024 * 1024 * 1024, comptes: 100000 },
} as const;

// Bouton « Supprimer » de l'administration : suppression directe pour le principal ; pour un
// administrateur secondaire, demande de suppression (ou suppression directe d'une maison
// independante, dans la limite de 10 par 24 h). Renvoie "supprime", "demande" ou null (annule).
export async function supprimerOuDemander(params: {
  estPrincipal: boolean;
  type: TypeElement;
  id: string;
  nom: string;
  parentId?: string;
  // Suppression directe permise a un secondaire (maison independante).
  directPourSecondaire?: boolean;
  confirmation: string;
  supprimer: () => Promise<void>;
}): Promise<"supprime" | "demande" | null> {
  try {
    if (params.estPrincipal || params.directPourSecondaire) {
      if (!confirm(params.confirmation)) return null;
      try {
        await params.supprimer();
        return "supprime";
      } catch (e) {
        if (params.estPrincipal || (e as Error).message !== "LIMITE_SUPPRESSIONS") throw e;
        const msg = await proposerDemandeSuppression({
          ...params,
          raison: "Vous avez déjà supprimé 10 maisons ces dernières 24 heures (limite pour les administrateurs secondaires).",
        });
        if (msg) alert(msg);
        return msg ? "demande" : null;
      }
    }
    const msg = await proposerDemandeSuppression(params);
    if (msg) alert(msg);
    return msg ? "demande" : null;
  } catch (e) {
    alert((e as Error).message);
    return null;
  }
}
