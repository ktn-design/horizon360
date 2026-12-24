"use client";

// Visite groupee en hologramme : plusieurs personnes, chacune avec son casque (et ou qu'elle
// soit), voient la meme maquette posee sur une table virtuelle. Chacun a sa place autour de la
// table et voit les autres (tete, mains, rayon) a leur place ; quand quelqu'un tourne ou zoome
// la maquette, elle bouge chez tout le monde.
// Messages instantanes Supabase (« Realtime broadcast » + « presence ») : rien n'est enregistre.
// Pour ne pas surcharger : 5 positions par seconde au plus par personne, et rien quand elle ne
// bouge pas ; les casques lissent le mouvement entre deux messages.
import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "./supabase";
import { empreinteMaquette } from "./pilotageMaquette";
import { creerTableauFleches, lireFleche, type Fleche, type TableauFleches } from "./flechesMaquette";

export const MAX_GROUPE = 8;
export const MAX_VOIX = 5;

export interface MembreGroupe {
  id: string;
  nom: string;
  casque: boolean;
  // voix : le son est active (la personne ecoute) ; main : elle demande la parole ;
  // admin : elle anime le groupe (choisit qui parle).
  voix: boolean;
  main?: boolean;
  admin?: boolean;
  depuis: number;
}

// Positions dans le repere de la table (metres ; centre de la table = origine).
// tete : x, y, z, puis orientation (quaternion x, y, z, w) ; mains : x, y, z, puis direction visee.
export interface PoseDistante {
  tete: number[];
  mains: number[][];
  recu: number;
}

// Maquette partagee : orientation (quaternion, repere de la table), taille (m), auteur.
export interface EtatMaquetteGroupe {
  q: number[];
  taille: number;
  par: string;
  numero: number;
}

export interface GroupeHolo {
  monId: string;
  membres: MembreGroupe[];
  poses: Map<string, PoseDistante>;
  maquette: EtatMaquetteGroupe | null;
  envoyerPose: (tete: number[], mains: number[][]) => void;
  envoyerMaquette: (q: number[], taille: number) => void;
  // Fleches posees sur la maquette par les participants.
  fleches: TableauFleches;
  envoyerFleche: (f: Omit<Fleche, "recu">) => void;
  monNom: string;
  // Personnes a qui l'admin a donne la parole (null : pas encore de choix recu).
  parole: string[] | null;
}

// Qui peut parler : l'admin (ou les admins) et les personnes a qui il a donne la parole,
// 5 au plus en tout. Sans admin dans le groupe : les 5 premiers qui ont active le son.
export function orateursDuGroupe(membres: MembreGroupe[], parole: string[] | null): Set<string> {
  const admins = membres.filter((m) => m.admin).map((m) => m.id);
  if (!admins.length) return new Set(membres.filter((m) => m.voix).slice(0, MAX_VOIX).map((m) => m.id));
  const presents = new Set(membres.map((m) => m.id));
  const choisis = (parole || []).filter((id) => presents.has(id) && !admins.includes(id));
  return new Set([...admins, ...choisis].slice(0, MAX_VOIX));
}

export interface SignalVoix {
  de: string;
  a: string;
  sdp?: { type: RTCSdpType; sdp: string };
  ice?: RTCIceCandidateInit;
}

export interface ConnexionGroupe {
  groupe: GroupeHolo;
  // Admin : emmene tout le groupe dans la visite 360 (adresse de la visite accompagnee).
  envoyerVisite: (adresse: string) => void;
  majPresence: (changement: Partial<Pick<MembreGroupe, "voix" | "nom" | "main">>) => void;
  // Admin : liste des personnes qui ont la parole (envoyee a tout le groupe).
  donnerParole: (ids: string[]) => void;
  envoyerSignal: (signal: Omit<SignalVoix, "de">) => void;
  quitter: () => void;
}

export function codeGroupeValide(code: string) {
  return /^[A-Z0-9]{6}$/.test(code);
}

// Lien d'invitation : la page courante + le code + l'empreinte de la maquette (une page peut
// en montrer plusieurs).
export function lienGroupe(url: string, code: string) {
  const adresse = new URL(window.location.href);
  adresse.search = "";
  adresse.hash = "";
  adresse.searchParams.set("groupe", code);
  adresse.searchParams.set("m", empreinteMaquette(url));
  return adresse.toString();
}

export function codeGroupeDepuisAdresse(url: string): string | null {
  if (typeof window === "undefined") return null;
  const p = new URLSearchParams(window.location.search);
  const code = (p.get("groupe") || "").toUpperCase();
  return codeGroupeValide(code) && p.get("m") === empreinteMaquette(url) ? code : null;
}

// Places autour de la table : les casques, dans l'ordre d'arrivee, repartis sur le cercle.
export function placesAutourDeLaTable(membres: MembreGroupe[]): Map<string, number> {
  const casques = membres.filter((m) => m.casque).sort((a, b) => a.depuis - b.depuis || (a.id < b.id ? -1 : 1));
  const places = new Map<string, number>();
  casques.forEach((m, i) => places.set(m.id, (i * 2 * Math.PI) / Math.max(1, casques.length)));
  return places;
}

// Seules les visites 360 du site sont acceptees (jamais une adresse exterieure).
export function adresseVisiteValide(adresse: string) {
  return /^\/(maisons|salles|hotels)\/[A-Za-z0-9_-]+(\/chambres\/[A-Za-z0-9_-]+)?\/visite\?ensemble=[A-Z0-9]{6}&auto=1$/.test(adresse);
}

function nombres(liste: unknown, longueur: number): number[] | null {
  if (!Array.isArray(liste) || liste.length !== longueur) return null;
  return liste.every((v) => typeof v === "number" && Number.isFinite(v)) ? (liste as number[]) : null;
}

const arrondi = (v: number) => Math.round(v * 1000) / 1000;

export function rejoindreGroupe(
  url: string,
  code: string,
  moi: { nom: string; casque: boolean; admin?: boolean },
  rappels: {
    onMembres: (membres: MembreGroupe[]) => void;
    onSignal: (signal: SignalVoix) => void;
    onConnecte: () => void;
    onVisite: (adresse: string) => void;
    onParole?: () => void;
  }
): ConnexionGroupe {
  const monId = crypto.randomUUID();
  const depuis = Date.now();
  let presence: MembreGroupe = { id: monId, nom: moi.nom, casque: moi.casque, voix: false, main: false, admin: !!moi.admin, depuis };
  const canal: RealtimeChannel = supabase.channel("holo-groupe-" + empreinteMaquette(url) + "-" + code, {
    config: { broadcast: { self: false }, presence: { key: monId } },
  });

  const fleches = creerTableauFleches();
  const groupe: GroupeHolo = {
    monId,
    fleches,
    monNom: moi.nom,
    parole: null,
    envoyerFleche: (f) => {
      fleches.ajouter(f);
      canal.send({ type: "broadcast", event: "fleche", payload: f }).catch(() => {});
    },
    membres: [presence],
    poses: new Map(),
    maquette: null,
    envoyerPose: (tete, mains) => {
      canal
        .send({ type: "broadcast", event: "pose", payload: { id: monId, t: tete.map(arrondi), m: mains.map((m) => m.map(arrondi)) } })
        .catch(() => {});
    },
    envoyerMaquette: (q, taille) => {
      groupe.maquette = { q, taille, par: monId, numero: (groupe.maquette?.numero ?? 0) + 1 };
      canal.send({ type: "broadcast", event: "maquette", payload: { id: monId, q: q.map((v) => Math.round(v * 1e4) / 1e4), taille: arrondi(taille) } }).catch(() => {});
    },
  };

  canal
    .on("broadcast", { event: "pose" }, ({ payload }) => {
      const id = typeof payload?.id === "string" ? payload.id : "";
      const tete = nombres(payload?.t, 7);
      if (!id || !tete) return;
      const mains = (Array.isArray(payload?.m) ? payload.m : [])
        .slice(0, 2)
        .map((m: unknown) => nombres(m, 6))
        .filter((m: number[] | null): m is number[] => !!m);
      groupe.poses.set(id, { tete, mains, recu: performance.now() });
    })
    .on("broadcast", { event: "maquette" }, ({ payload }) => {
      const q = nombres(payload?.q, 4);
      const taille = payload?.taille;
      if (!q || typeof taille !== "number" || !Number.isFinite(taille) || taille <= 0) return;
      groupe.maquette = { q, taille, par: String(payload?.id || ""), numero: (groupe.maquette?.numero ?? 0) + 1 };
    })
    .on("broadcast", { event: "fleche" }, ({ payload }) => {
      const f = lireFleche(payload);
      if (f) fleches.ajouter(f);
    })
    .on("broadcast", { event: "visite" }, ({ payload }) => {
      const adresse = typeof payload?.adresse === "string" ? payload.adresse : "";
      if (adresseVisiteValide(adresse)) rappels.onVisite(adresse);
    })
    .on("broadcast", { event: "parole" }, ({ payload }) => {
      // Seul un admin du groupe distribue la parole.
      const de = typeof payload?.de === "string" ? payload.de : "";
      if (!groupe.membres.some((m) => m.id === de && m.admin)) return;
      const ids = Array.isArray(payload?.ids) ? payload.ids.filter((v: unknown): v is string => typeof v === "string").slice(0, MAX_VOIX) : [];
      groupe.parole = ids;
      rappels.onParole?.();
    })
    .on("broadcast", { event: "signal" }, ({ payload }) => {
      const s = payload as SignalVoix;
      if (s?.a === monId && typeof s.de === "string") rappels.onSignal(s);
    })
    .on("presence", { event: "sync" }, () => {
      const membres = Object.values(canal.presenceState<MembreGroupe>())
        .map((liste) => liste[0] as unknown as MembreGroupe | undefined)
        .filter((m): m is MembreGroupe => !!m && typeof m.id === "string")
        .sort((a, b) => a.depuis - b.depuis);
      groupe.membres = membres.length ? membres : [presence];
      for (const id of groupe.poses.keys()) if (!membres.some((m) => m.id === id)) groupe.poses.delete(id);
      rappels.onMembres(groupe.membres);
    })
    .on("presence", { event: "join" }, () => {
      // Le premier arrive renvoie l'etat de la maquette aux nouveaux venus ; l'admin, la parole.
      setTimeout(() => {
        const premier = groupe.membres.find((m) => m.casque);
        if (premier?.id === monId && groupe.maquette) groupe.envoyerMaquette(groupe.maquette.q, groupe.maquette.taille);
        if (presence.admin) envoyerParole();
      }, 400);
    })
    .subscribe((statut) => {
      if (statut === "SUBSCRIBED") {
        canal.track(presence).catch(() => {});
        rappels.onConnecte();
      }
    });

  function envoyerParole() {
    canal.send({ type: "broadcast", event: "parole", payload: { de: monId, ids: groupe.parole || [] } }).catch(() => {});
  }

  return {
    groupe,
    donnerParole: (ids) => {
      if (!presence.admin) return;
      groupe.parole = ids.slice(0, MAX_VOIX);
      envoyerParole();
      rappels.onParole?.();
    },
    majPresence: (changement) => {
      presence = { ...presence, ...changement };
      canal.track(presence).catch(() => {});
    },
    envoyerVisite: (adresse) => {
      canal.send({ type: "broadcast", event: "visite", payload: { adresse } }).catch(() => {});
    },
    envoyerSignal: (signal) => {
      canal.send({ type: "broadcast", event: "signal", payload: { ...signal, de: monId } }).catch(() => {});
    },
    quitter: () => {
      canal.untrack().catch(() => {});
      supabase.removeChannel(canal).catch(() => {});
    },
  };
}
