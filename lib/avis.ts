// Avis des clients (accueil) : table public.avis, voir supabase/migrations/20261210_avis.sql.
import { supabase } from "./supabase";

export type StatutAvis = "en_attente" | "publie" | "refuse";

export interface Avis {
  id: string;
  userId: string;
  nom: string;
  ville: string;
  note: number;
  commentaire: string;
  statut: StatutAvis;
  reponseAdmin: string | null;
  createdAt: string;
  modifieAt: string;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function depuisDb(r: any): Avis {
  return {
    id: r.id,
    userId: r.user_id,
    nom: r.nom,
    ville: r.ville || "",
    note: r.note,
    commentaire: r.commentaire,
    statut: r.statut,
    reponseAdmin: r.reponse_admin,
    createdAt: r.created_at,
    modifieAt: r.modifie_at,
  };
}

function erreurAvis(e: { message?: string; code?: string } | null): Error {
  if (e && (e.code === "42P01" || /relation .*avis.* does not exist/i.test(e.message || ""))) {
    return new Error("Les avis ne sont pas encore activés : exécutez la migration 20261210_avis.sql dans Supabase.");
  }
  return new Error(e?.message || "Erreur inconnue");
}

// Accueil : les avis publies les plus recents. Table absente = aucun avis (pas d'erreur).
export async function getAvisPublies(limite = 30): Promise<Avis[]> {
  const { data, error } = await supabase
    .from("avis")
    .select("*")
    .eq("statut", "publie")
    .order("created_at", { ascending: false })
    .limit(limite);
  if (error) return [];
  return (data || []).map(depuisDb);
}

export async function getMonAvis(userId: string): Promise<Avis | null> {
  const { data, error } = await supabase.from("avis").select("*").eq("user_id", userId).maybeSingle();
  if (error) return null;
  return data ? depuisDb(data) : null;
}

export async function enregistrerMonAvis(params: {
  existant: Avis | null;
  nom: string;
  ville: string;
  note: number;
  commentaire: string;
}): Promise<Avis> {
  const valeurs = {
    nom: params.nom.trim().slice(0, 80),
    ville: params.ville.trim().slice(0, 80),
    note: Math.min(5, Math.max(1, Math.round(params.note))),
    commentaire: params.commentaire.trim().slice(0, 1000),
  };
  const requete = params.existant
    ? supabase.from("avis").update(valeurs).eq("id", params.existant.id).select().single()
    : supabase.from("avis").insert(valeurs).select().single();
  const { data, error } = await requete;
  if (error) throw erreurAvis(error);
  return depuisDb(data);
}

export async function supprimerAvis(id: string): Promise<void> {
  const { error } = await supabase.from("avis").delete().eq("id", id);
  if (error) throw erreurAvis(error);
}

// --- Administrateur principal ---
export async function getTousLesAvis(): Promise<Avis[]> {
  const { data, error } = await supabase.from("avis").select("*").order("modifie_at", { ascending: false });
  if (error) throw erreurAvis(error);
  return (data || []).map(depuisDb);
}

export async function modererAvis(id: string, changement: { statut?: StatutAvis; reponseAdmin?: string | null }): Promise<void> {
  const valeurs: Record<string, unknown> = {};
  if (changement.statut) valeurs.statut = changement.statut;
  if (changement.reponseAdmin !== undefined) valeurs.reponse_admin = changement.reponseAdmin?.trim() || null;
  const { error } = await supabase.from("avis").update(valeurs).eq("id", id);
  if (error) throw erreurAvis(error);
}

export async function compterAvisEnAttente(): Promise<number> {
  const { count, error } = await supabase.from("avis").select("id", { count: "exact", head: true }).eq("statut", "en_attente");
  if (error) return 0;
  return count || 0;
}
