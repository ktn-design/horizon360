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
  id?: string;
}

// Video du guide (lib/cameraGuide.ts) : en marche ou non, et sa place dans chaque piece
// (direction ou il se tient, par adresse de la photo 360).
export interface EtatCamera {
  actif: boolean;
  places: Record<string, number>;
}

export interface SignalCamera {
  de: string;
  a: string;
  sdp?: { type: RTCSdpType; sdp: string };
  ice?: RTCIceCandidateInit;
}

function lireEtatCamera(p: unknown): EtatCamera | null {
  const o = p as { actif?: unknown; places?: unknown } | null;
  if (!o || typeof o.actif !== "boolean") return null;
  const places: Record<string, number> = {};
  if (o.places && typeof o.places === "object") {
    for (const [url, yaw] of Object.entries(o.places as Record<string, unknown>).slice(0, 200)) {
      if (typeof yaw === "number" && Number.isFinite(yaw)) places[url] = yaw;
    }
  }
  return { actif: o.actif, places };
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
  monId: string;
  envoyerVue: (etat: EtatVue) => void;
  envoyerCamera: (etat: EtatCamera) => void;
  envoyerSignalCamera: (signal: Omit<SignalCamera, "de">) => void;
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
    onCamera?: (etat: EtatCamera) => void;
    onSignalCamera?: (signal: SignalCamera) => void;
  }
): SessionEnsemble {
  const monId = crypto.randomUUID();
  const canal: RealtimeChannel = supabase.channel("visite-ensemble-" + code, {
    config: { broadcast: { self: false }, presence: { key: monId } },
  });
  canal
    .on("broadcast", { event: "camera" }, ({ payload }) => {
      const etat = lireEtatCamera(payload);
      if (etat) rappels.onCamera?.(etat);
    })
    .on("broadcast", { event: "camsig" }, ({ payload }) => {
      const s = payload as SignalCamera;
      if (s?.a === monId && typeof s.de === "string") rappels.onSignalCamera?.(s);
    })
    .on("broadcast", { event: "vue" }, ({ payload }) => rappels.onVue(payload as EtatVue))
    .on("broadcast", { event: "message" }, ({ payload }) => rappels.onMessage(payload as MessageEnsemble))
    .on("presence", { event: "sync" }, () => {
      const etat = canal.presenceState<Participant>();
      rappels.onParticipants(Object.values(etat).map((liste) => liste[0]).filter(Boolean));
    })
    .on("presence", { event: "join" }, () => rappels.onArrivee())
    .subscribe((statut) => {
      rappels.onConnecte(statut === "SUBSCRIBED");
      if (statut === "SUBSCRIBED") canal.track({ ...moi, id: monId }).catch(() => {});
    });

  return {
    monId,
    envoyerCamera: (etat) => {
      canal.send({ type: "broadcast", event: "camera", payload: etat }).catch(() => {});
    },
    envoyerSignalCamera: (signal) => {
      canal.send({ type: "broadcast", event: "camsig", payload: { ...signal, de: monId } }).catch(() => {});
    },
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
