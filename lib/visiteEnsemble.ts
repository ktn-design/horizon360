"use client";

// Visite accompagnee en direct : un guide (agent, proprietaire, proche...) et ses invites
// partagent la meme visite 360. Messages instantanes de Supabase (« Realtime broadcast ») :
// rien n'est enregistre dans la base, tout disparait a la fin de la visite.
import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "./supabase";

export interface EtatVue {
  url: string;
  variante: string | null;
  yaw: number;
  pitch: number;
  zoom: number;
}

export interface MessageEnsemble {
  id: string;
  nom: string;
  texte: string;
  guide: boolean;
}

export interface Participant {
  nom: string;
  guide: boolean;
}

export function nouveauCode(): string {
  const lettres = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  const aleatoire = crypto.getRandomValues(new Uint8Array(6));
  for (const n of aleatoire) code += lettres[n % lettres.length];
  return code;
}

export function codeDepuisAdresse(): string | null {
  if (typeof window === "undefined") return null;
  const code = new URLSearchParams(window.location.search).get("ensemble");
  return code && /^[A-Z0-9]{6}$/.test(code) ? code : null;
}

export function adresseInvitation(code: string): string {
  return window.location.origin + window.location.pathname + "?ensemble=" + code;
}

export function nomMemorise(): string {
  try {
    return localStorage.getItem("h360-nom-visite") || "";
  } catch {
    return "";
  }
}

export function memoriserNom(nom: string) {
  try {
    localStorage.setItem("h360-nom-visite", nom);
  } catch {
    // sans consequence
  }
}

export interface SessionEnsemble {
  envoyerVue: (etat: EtatVue) => void;
  envoyerMessage: (texte: string) => void;
  quitter: () => void;
}

export function rejoindreEnsemble(
  code: string,
  moi: Participant,
  rappels: {
    onVue: (etat: EtatVue) => void;
    onMessage: (message: MessageEnsemble) => void;
    onParticipants: (participants: Participant[]) => void;
    // Un participant vient d'arriver : le guide lui renvoie la vue actuelle.
    onArrivee: () => void;
    onConnecte: (connecte: boolean) => void;
  }
): SessionEnsemble {
  const canal: RealtimeChannel = supabase.channel("visite-ensemble-" + code, {
    config: { broadcast: { self: false }, presence: { key: crypto.randomUUID() } },
  });
  canal
    .on("broadcast", { event: "vue" }, ({ payload }) => rappels.onVue(payload as EtatVue))
    .on("broadcast", { event: "message" }, ({ payload }) => rappels.onMessage(payload as MessageEnsemble))
    .on("presence", { event: "sync" }, () => {
      const etat = canal.presenceState<Participant>();
      rappels.onParticipants(Object.values(etat).map((liste) => liste[0]).filter(Boolean));
    })
    .on("presence", { event: "join" }, () => rappels.onArrivee())
    .subscribe((statut) => {
      rappels.onConnecte(statut === "SUBSCRIBED");
      if (statut === "SUBSCRIBED") canal.track(moi).catch(() => {});
    });

  return {
    envoyerVue: (etat) => {
      canal.send({ type: "broadcast", event: "vue", payload: etat }).catch(() => {});
    },
    envoyerMessage: (texte) => {
      const message: MessageEnsemble = { id: crypto.randomUUID(), nom: moi.nom, texte: texte.slice(0, 500), guide: moi.guide };
      canal.send({ type: "broadcast", event: "message", payload: message }).catch(() => {});
      rappels.onMessage(message);
    },
    quitter: () => {
      canal.untrack().catch(() => {});
      supabase.removeChannel(canal).catch(() => {});
    },
  };
}
