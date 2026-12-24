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

// Invite : piece ou il se trouve et direction de son regard (envoyees au guide 3 fois par
// seconde au plus), s'il est dans un casque et s'il pose une question a voix haute.
export interface PositionInvite {
  id: string;
  nom: string;
  url: string;
  yaw: number;
  pitch: number;
  casque: boolean;
  question: boolean;
  recu: number;
}

// libre : chacun circule ; verrou : tout le monde reste dans la piece du guide (par defaut).
export type ModeVisite = "libre" | "verrou";

// Fleche posee par le guide dans une piece (une seule a la fois, 20 s).
export interface Fleche360 {
  id: string;
  url: string;
  yaw: number;
  pitch: number;
  nom: string;
  recu: number;
}
export const DUREE_FLECHE_360 = 20000;

const angle = (v: unknown) => typeof v === "number" && Number.isFinite(v);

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
  envoyerPosition: (p: Omit<PositionInvite, "id" | "nom" | "recu">) => void;
  envoyerMode: (mode: ModeVisite) => void;
  // Guide : tout le monde vient tout de suite dans cette piece.
  rassembler: (url: string) => void;
  envoyerFleche: (f: Omit<Fleche360, "id" | "nom" | "recu">) => Fleche360;
  envoyerSignalQuestion: (signal: Omit<SignalCamera, "de">) => void;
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
    onPosition?: (p: PositionInvite) => void;
    onMode?: (mode: ModeVisite) => void;
    onRassembler?: (url: string) => void;
    onFleche?: (f: Fleche360) => void;
    onSignalQuestion?: (signal: SignalCamera) => void;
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
    .on("broadcast", { event: "position" }, ({ payload }) => {
      const p = payload as PositionInvite;
      if (!p || typeof p.id !== "string" || typeof p.url !== "string" || !angle(p.yaw) || !angle(p.pitch)) return;
      rappels.onPosition?.({ id: p.id, nom: String(p.nom || "").slice(0, 40), url: p.url, yaw: p.yaw, pitch: p.pitch, casque: !!p.casque, question: !!p.question, recu: Date.now() });
    })
    .on("broadcast", { event: "mode" }, ({ payload }) => {
      if (payload?.mode === "libre" || payload?.mode === "verrou") rappels.onMode?.(payload.mode);
    })
    .on("broadcast", { event: "rassembler" }, ({ payload }) => {
      if (typeof payload?.url === "string") rappels.onRassembler?.(payload.url);
    })
    .on("broadcast", { event: "fleche360" }, ({ payload }) => {
      const f = payload as Fleche360;
      if (!f || typeof f.id !== "string" || typeof f.url !== "string" || !angle(f.yaw) || !angle(f.pitch)) return;
      rappels.onFleche?.({ id: f.id, url: f.url, yaw: f.yaw, pitch: f.pitch, nom: String(f.nom || "").slice(0, 40), recu: Date.now() });
    })
    .on("broadcast", { event: "qsig" }, ({ payload }) => {
      const s = payload as SignalCamera;
      if (s?.a === monId && typeof s.de === "string") rappels.onSignalQuestion?.(s);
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
    envoyerSignalQuestion: (signal) => {
      canal.send({ type: "broadcast", event: "qsig", payload: { ...signal, de: monId } }).catch(() => {});
    },
    envoyerPosition: (p) => {
      const arrondi = (v: number) => Math.round(v * 1000) / 1000;
      canal
        .send({ type: "broadcast", event: "position", payload: { ...p, yaw: arrondi(p.yaw), pitch: arrondi(p.pitch), id: monId, nom: moi.nom } })
        .catch(() => {});
    },
    envoyerMode: (mode) => {
      canal.send({ type: "broadcast", event: "mode", payload: { mode } }).catch(() => {});
    },
    rassembler: (url) => {
      canal.send({ type: "broadcast", event: "rassembler", payload: { url } }).catch(() => {});
    },
    envoyerFleche: (f) => {
      const fleche: Fleche360 = { ...f, id: crypto.randomUUID(), nom: moi.nom, recu: Date.now() };
      canal.send({ type: "broadcast", event: "fleche360", payload: fleche }).catch(() => {});
      return fleche;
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
