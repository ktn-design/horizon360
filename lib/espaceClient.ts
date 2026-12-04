"use client";

// Espace client : favoris et messagerie client <-> administrateur.
// Les droits sont verifies par la base (supabase/migrations/20261204_espace_client.sql) :
// un client ne lit et n'ecrit que ses propres favoris et conversations.

import { signalerEvenement } from "./notifications";
import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "./supabase";

export type TypeBienFavori = "maison" | "hotel" | "salle";

// Lignes telles que renvoyees par la base.
interface LigneFavori { type_bien: TypeBienFavori; bien_id: string; created_at: string }
interface LigneConversation {
  id: string; client_id: string; client_email: string; client_nom: string | null; sujet: string;
  reservation_id: string | null; type_bien: TypeBienFavori | null; bien_id: string | null;
  statut: string; apercu: string | null; dernier_message_at: string;
  non_lus_client: number | null; non_lus_admin: number | null; created_at: string;
}
interface LigneMessage {
  id: string; conversation_id: string; auteur: string; contenu: string; lu: boolean; created_at: string;
  reponse_a?: string | null; piece_jointe?: PieceJointe | null;
}

// ---------------------------------------------------------------------
// Profil
// ---------------------------------------------------------------------

export interface ProfilClient {
  nom: string;
  telephone: string;
}

// Nom et telephone gardes dans les metadonnees du compte Supabase (Google remplit deja
// full_name ; le client peut le modifier dans son espace).
export function profilClient(user: User | null): ProfilClient {
  const meta = (user?.user_metadata || {}) as Record<string, unknown>;
  const texte = (v: unknown) => (typeof v === "string" ? v : "");
  return {
    nom: texte(meta.nom_complet) || texte(meta.full_name) || texte(meta.name),
    telephone: texte(meta.telephone),
  };
}

export async function sauvegarderProfilClient(profil: ProfilClient) {
  const { error } = await supabase.auth.updateUser({
    data: { nom_complet: profil.nom.trim(), telephone: profil.telephone.trim() },
  });
  if (error) throw new Error(error.message);
}

// ---------------------------------------------------------------------
// Favoris
// ---------------------------------------------------------------------

export interface Favori {
  typeBien: TypeBienFavori;
  bienId: string;
  creeLe: string;
}

export async function getMesFavoris(): Promise<Favori[]> {
  const { data, error } = await supabase.from("favoris").select("*").order("created_at", { ascending: false });
  if (error || !data) return [];
  return (data as LigneFavori[]).map((d) => ({ typeBien: d.type_bien, bienId: d.bien_id, creeLe: d.created_at }));
}

export async function estFavori(typeBien: TypeBienFavori, bienId: string): Promise<boolean> {
  const { data } = await supabase
    .from("favoris")
    .select("bien_id")
    .eq("type_bien", typeBien)
    .eq("bien_id", bienId)
    .maybeSingle();
  return !!data;
}

export async function ajouterFavori(typeBien: TypeBienFavori, bienId: string) {
  const { error } = await supabase.from("favoris").upsert({ type_bien: typeBien, bien_id: bienId });
  if (error) throw new Error(error.message);
}

export async function retirerFavori(typeBien: TypeBienFavori, bienId: string) {
  const { error } = await supabase.from("favoris").delete().eq("type_bien", typeBien).eq("bien_id", bienId);
  if (error) throw new Error(error.message);
}

// ---------------------------------------------------------------------
// Conversations et messages
// ---------------------------------------------------------------------

export interface Conversation {
  id: string;
  clientId: string;
  clientEmail: string;
  clientNom: string;
  sujet: string;
  reservationId?: string;
  typeBien?: TypeBienFavori;
  bienId?: string;
  statut: "ouverte" | "fermee";
  apercu: string;
  dernierMessageLe: string;
  nonLusClient: number;
  nonLusAdmin: number;
  creeLe: string;
}

// Fichier joint a un message (stockage prive "messagerie", dossier = id de la conversation).
export interface PieceJointe {
  nom: string;
  chemin: string;
  type: string;
  taille: number;
}

export interface MessageConversation {
  id: string;
  conversationId: string;
  auteur: "client" | "admin";
  contenu: string;
  lu: boolean;
  creeLe: string;
  reponseA?: string;
  pieceJointe?: PieceJointe;
}

function dbVersConversation(d: LigneConversation): Conversation {
  return {
    id: d.id,
    clientId: d.client_id,
    clientEmail: d.client_email,
    clientNom: d.client_nom || "",
    sujet: d.sujet,
    reservationId: d.reservation_id || undefined,
    typeBien: d.type_bien || undefined,
    bienId: d.bien_id || undefined,
    statut: d.statut === "fermee" ? "fermee" : "ouverte",
    apercu: d.apercu || "",
    dernierMessageLe: d.dernier_message_at,
    nonLusClient: d.non_lus_client || 0,
    nonLusAdmin: d.non_lus_admin || 0,
    creeLe: d.created_at,
  };
}

function dbVersMessage(d: LigneMessage): MessageConversation {
  return {
    id: d.id,
    conversationId: d.conversation_id,
    auteur: d.auteur === "admin" ? "admin" : "client",
    contenu: d.contenu,
    lu: d.lu,
    creeLe: d.created_at,
    reponseA: d.reponse_a || undefined,
    pieceJointe: d.piece_jointe || undefined,
  };
}

// Admin > Messages : toutes les conversations (le RLS les montre toutes a l'administrateur principal).
// Espace client : passer clientId, sinon un administrateur y verrait aussi les conversations
// des autres clients comme si c'etaient les siennes (et ne pourrait pas y repondre).
export async function getConversations(clientId?: string): Promise<Conversation[]> {
  let requete = supabase.from("conversations").select("*");
  if (clientId) requete = requete.eq("client_id", clientId);
  const { data, error } = await requete.order("dernier_message_at", { ascending: false });
  if (error || !data) return [];
  return data.map(dbVersConversation);
}

export async function getMessages(conversationId: string): Promise<MessageConversation[]> {
  const { data, error } = await supabase
    .from("messages_conversation")
    .select("*")
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: true });
  if (error || !data) return [];
  return data.map(dbVersMessage);
}

// Le client ouvre une nouvelle conversation avec son premier message.
export async function ouvrirConversation(params: {
  user: User;
  sujet: string;
  message: string;
  reservationId?: string;
  typeBien?: TypeBienFavori;
  bienId?: string;
}): Promise<string> {
  const { data, error } = await supabase
    .from("conversations")
    .insert({
      client_email: params.user.email,
      client_nom: profilClient(params.user).nom,
      sujet: params.sujet.trim().slice(0, 200),
      reservation_id: params.reservationId || null,
      type_bien: params.typeBien || null,
      bien_id: params.bienId || null,
    })
    .select("id")
    .single();
  if (error || !data) throw new Error(error?.message || "Conversation non creee");
  await envoyerMessage(data.id, "client", params.message);
  return data.id;
}

export async function envoyerMessage(
  conversationId: string,
  auteur: "client" | "admin",
  contenu: string,
  options?: { reponseA?: string; pieceJointe?: PieceJointe }
) {
  const texte = contenu.trim();
  if (!texte && !options?.pieceJointe) return;
  const ligne: Record<string, unknown> = { conversation_id: conversationId, auteur, contenu: texte.slice(0, 4000) };
  // Colonnes ajoutees par 20261205_messagerie_pieces_jointes.sql : envoyees seulement si utilisees,
  // pour que les messages simples marchent meme avant cette migration.
  if (options?.reponseA) ligne.reponse_a = options.reponseA;
  if (options?.pieceJointe) ligne.piece_jointe = options.pieceJointe;
  const { error } = await supabase.from("messages_conversation").insert(ligne);
  if (error) throw new Error(error.message);
  signalerEvenement({ type: "message", id: conversationId });
}

// ---------------------------------------------------------------------
// Pieces jointes
// ---------------------------------------------------------------------

export const TAILLE_MAX_PIECE_JOINTE = 4 * 1024 * 1024;
export const TYPES_PIECES_JOINTES =
  "image/*,application/pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip";

export function tailleLisible(octets: number): string {
  if (octets < 1024) return octets + " o";
  if (octets < 1024 * 1024) return Math.round(octets / 1024) + " Ko";
  return (octets / (1024 * 1024)).toFixed(1).replace(".", ",") + " Mo";
}

// Envoie le fichier dans le dossier de la conversation et renvoie sa description.
export async function televerserPieceJointe(conversationId: string, fichier: File): Promise<PieceJointe> {
  if (fichier.size > TAILLE_MAX_PIECE_JOINTE) throw new Error("trop_lourd");
  const nomPropre = fichier.name.normalize("NFD").replace(/\p{M}/gu, "").replace(/[^a-zA-Z0-9._-]+/g, "_").slice(-80);
  const chemin = conversationId + "/" + Date.now() + "-" + Math.random().toString(36).slice(2, 8) + "-" + nomPropre;
  const { error } = await supabase.storage
    .from("messagerie")
    .upload(chemin, fichier, { contentType: fichier.type || "application/octet-stream", upsert: false });
  if (error) throw new Error(error.message);
  return { nom: fichier.name, chemin, type: fichier.type || "application/octet-stream", taille: fichier.size };
}

// Lien temporaire (1 h) pour afficher ou telecharger un fichier : le stockage est prive.
const cacheLiens = new Map<string, { url: string; expire: number }>();
export async function lienPieceJointe(chemin: string, telecharger?: string): Promise<string | null> {
  const cle = chemin + "|" + (telecharger || "");
  const enCache = cacheLiens.get(cle);
  if (enCache && enCache.expire > Date.now()) return enCache.url;
  const { data, error } = await supabase.storage
    .from("messagerie")
    .createSignedUrl(chemin, 3600, telecharger ? { download: telecharger } : undefined);
  if (error || !data) return null;
  cacheLiens.set(cle, { url: data.signedUrl, expire: Date.now() + 50 * 60 * 1000 });
  return data.signedUrl;
}

export async function marquerConversationLue(conversationId: string) {
  await supabase.rpc("marquer_conversation_lue", { p_conversation: conversationId });
}

// Administrateur principal : fermer / rouvrir / supprimer.
export async function changerStatutConversation(conversationId: string, statut: "ouverte" | "fermee") {
  const { error } = await supabase.from("conversations").update({ statut }).eq("id", conversationId);
  if (error) throw new Error(error.message);
}

export async function supprimerConversation(conversationId: string) {
  const { error } = await supabase.from("conversations").delete().eq("id", conversationId);
  if (error) throw new Error(error.message);
}

// Administrateur principal : ouvre une conversation avec le client qui a ecrit via le
// formulaire de contact. Renvoie null si cet email n'a pas de compte client.
export async function ouvrirConversationAvecClient(params: {
  email: string;
  nom: string;
  sujet: string;
  message: string;
}): Promise<string | null> {
  const { data: clientId, error: erreurClient } = await supabase.rpc("client_id_par_email", { p_email: params.email });
  if (erreurClient) throw new Error(erreurClient.message);
  if (!clientId) return null;

  const { data, error } = await supabase
    .from("conversations")
    .insert({
      client_id: clientId,
      client_email: params.email.trim().toLowerCase(),
      client_nom: params.nom,
      sujet: params.sujet.trim().slice(0, 200),
    })
    .select("id")
    .single();
  if (error || !data) throw new Error(error?.message || "Conversation non creee");
  await envoyerMessage(data.id, "admin", params.message);
  return data.id;
}

// Temps reel : rappelle `surChangement` des qu'un message ou une conversation visible
// par ce compte change. Renvoie la fonction d'arret.
export function ecouterMessagerie(nomCanal: string, surChangement: () => void): () => void {
  const canal = supabase
    .channel(nomCanal + "-" + Math.random().toString(36).slice(2))
    .on("postgres_changes", { event: "*", schema: "public", table: "conversations" }, surChangement)
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages_conversation" }, surChangement)
    .subscribe();
  // Filet de securite si le temps reel n'est pas active sur le projet Supabase.
  const intervalle = setInterval(surChangement, 30000);
  return () => {
    clearInterval(intervalle);
    supabase.removeChannel(canal);
  };
}

// Nombre total de messages non lus pour le client connecte (badge de la barre de navigation).
export async function compterNonLusClient(userId: string): Promise<number> {
  const { data, error } = await supabase
    .from("conversations")
    .select("non_lus_client")
    .eq("client_id", userId)
    .gt("non_lus_client", 0);
  if (error || !data) return 0;
  return (data as Pick<LigneConversation, "non_lus_client">[]).reduce((total, d) => total + (d.non_lus_client || 0), 0);
}

// Badge commun (barre de navigation, espace client) : se met a jour en direct.

export function useNonLusClient(user: User | null): number {
  const [nonLus, setNonLus] = useState(0);
  useEffect(() => {
    if (!user) return;
    let actif = true;
    const rafraichir = () => {
      compterNonLusClient(user.id).then((n) => {
        if (actif) setNonLus(n);
      });
    };
    rafraichir();
    const arreter = ecouterMessagerie("badge", rafraichir);
    return () => {
      actif = false;
      arreter();
    };
  }, [user]);
  return user ? nonLus : 0;
}
