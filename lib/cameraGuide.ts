"use client";

// Video du guide en direct (visite accompagnee) : la camera et le micro du guide partent
// directement vers chaque invite (WebRTC, sans serveur video), dans un seul sens.
// Prevu pour les petits groupes : MAX_SPECTATEURS invites au plus.
// La mise en relation passe par le canal de la visite (lib/visiteEnsemble.ts, evenement "camsig").
import type { SignalCamera } from "./visiteEnsemble";

export const MAX_SPECTATEURS = 8;
const SERVEURS = [{ urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] }];

type Envoyer = (signal: Omit<SignalCamera, "de">) => void;

// Camera du guide : celle choisie (camera du presentateur branchee a l'ordinateur, boitier
// de capture...) ou, a defaut, la camera avant (telephone tenu droit).
// Qualite choisie par le guide selon sa connexion : 480p (connexion faible), 720p (HD),
// 1080p (Full HD). Debit maximal envoye a CHAQUE invite.
export type QualiteVideo = 480 | 720 | 1080;
export const QUALITES: Record<QualiteVideo, { debit: number }> = {
  480: { debit: 1_000_000 },
  720: { debit: 1_800_000 },
  1080: { debit: 3_000_000 },
};

export async function ouvrirCamera(cameraId?: string, microId?: string, qualite: QualiteVideo = 720): Promise<MediaStream> {
  const audio: MediaTrackConstraints = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
  if (microId) audio.deviceId = { exact: microId };
  const long = Math.round((qualite * 16) / 9);
  const video: MediaTrackConstraints = cameraId
    ? { deviceId: { exact: cameraId }, width: { ideal: long }, height: { ideal: qualite }, frameRate: { ideal: 25, max: 30 } }
    : { facingMode: "user", width: { ideal: qualite }, height: { ideal: long }, frameRate: { ideal: 25, max: 30 } };
  try {
    return await navigator.mediaDevices.getUserMedia({ video, audio });
  } catch (e) {
    // Appareil choisi debranche : on reprend ceux par defaut.
    if (cameraId || microId) return ouvrirCamera(undefined, undefined, qualite);
    throw e;
  }
}

export interface Appareil {
  id: string;
  nom: string;
}

// Cameras et micros de l'appareil (leurs noms ne sont connus qu'apres l'autorisation).
export async function listerAppareils(): Promise<{ cameras: Appareil[]; micros: Appareil[] }> {
  const liste = await navigator.mediaDevices.enumerateDevices();
  const nommer = (type: MediaDeviceKind, prefixe: string) =>
    liste.filter((d) => d.kind === type && d.deviceId).map((d, i) => ({ id: d.deviceId, nom: d.label || prefixe + " " + (i + 1) }));
  return { cameras: nommer("videoinput", "Camera"), micros: nommer("audioinput", "Micro") };
}

const CLE_APPAREILS = "h360-appareils-guide";
export interface ChoixAppareils {
  camera?: string;
  micro?: string;
  qualite?: QualiteVideo;
}
export function appareilsMemorises(): ChoixAppareils {
  try {
    const o = JSON.parse(localStorage.getItem(CLE_APPAREILS) || "{}");
    return {
      camera: typeof o.camera === "string" ? o.camera : undefined,
      micro: typeof o.micro === "string" ? o.micro : undefined,
      qualite: o.qualite === 480 || o.qualite === 720 || o.qualite === 1080 ? o.qualite : undefined,
    };
  } catch {
    return {};
  }
}
export function memoriserAppareils(choix: ChoixAppareils) {
  try {
    localStorage.setItem(CLE_APPAREILS, JSON.stringify(choix));
  } catch {
    // sans consequence
  }
}

// Invite : micro pour poser une question au guide a voix haute.
export async function ouvrirMicro(): Promise<MediaStream> {
  return navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
}

async function appliquerSignal(pc: RTCPeerConnection, attente: RTCIceCandidateInit[], signal: SignalCamera) {
  if (signal.sdp) {
    await pc.setRemoteDescription(signal.sdp);
    for (const c of attente.splice(0)) await pc.addIceCandidate(c).catch(() => {});
  } else if (signal.ice) {
    if (pc.remoteDescription) await pc.addIceCandidate(signal.ice).catch(() => {});
    else attente.push(signal.ice);
  }
}

// Guide : une liaison par invite present.
export function diffuserCamera(flux: MediaStream, envoyer: Envoyer, debitMax?: number) {
  const liaisons = new Map<string, { pc: RTCPeerConnection; attente: RTCIceCandidateInit[] }>();

  function fermer(id: string) {
    liaisons.get(id)?.pc.close();
    liaisons.delete(id);
  }

  async function appeler(id: string) {
    const pc = new RTCPeerConnection({ iceServers: SERVEURS });
    const liaison = { pc, attente: [] as RTCIceCandidateInit[] };
    liaisons.set(id, liaison);
    flux.getTracks().forEach((piste) => pc.addTrack(piste, flux));
    pc.onicecandidate = (e) => {
      if (e.candidate) envoyer({ a: id, ice: e.candidate.toJSON() });
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "failed" && liaisons.get(id)?.pc === pc) {
        fermer(id); // nouvel essai au prochain passage de majSpectateurs
      }
    };
    const offre = await pc.createOffer();
    await pc.setLocalDescription(offre);
    envoyer({ a: id, sdp: { type: offre.type, sdp: offre.sdp || "" } });
    // Qualite : on autorise le debit de la qualite choisie (le navigateur baisse seul si la
    // connexion faiblit, en gardant le son en priorite).
    if (debitMax) {
      for (const emetteur of pc.getSenders()) {
        if (emetteur.track?.kind !== "video") continue;
        const p = emetteur.getParameters();
        if (!p.encodings?.length) p.encodings = [{}];
        p.encodings[0].maxBitrate = debitMax;
        emetteur.setParameters(p).catch(() => {});
      }
    }
  }

  return {
    majSpectateurs: (ids: string[]) => {
      const voulus = new Set(ids.slice(0, MAX_SPECTATEURS));
      for (const id of [...liaisons.keys()]) if (!voulus.has(id)) fermer(id);
      for (const id of voulus) if (!liaisons.has(id)) appeler(id).catch(() => fermer(id));
    },
    recevoir: (signal: SignalCamera) => {
      const l = liaisons.get(signal.de);
      if (l) appliquerSignal(l.pc, l.attente, signal).catch(() => fermer(signal.de));
    },
    arreter: () => {
      for (const id of [...liaisons.keys()]) fermer(id);
      flux.getTracks().forEach((p) => p.stop());
    },
  };
}

// Invite : repond a l'appel du guide et recoit sa video (avec le son).
export function regarderCamera(envoyer: Envoyer, onFlux: (flux: MediaStream | null) => void) {
  let liaison: { pc: RTCPeerConnection; attente: RTCIceCandidateInit[]; de: string } | null = null;

  function fermer() {
    liaison?.pc.close();
    liaison = null;
    onFlux(null);
  }

  return {
    recevoir: async (signal: SignalCamera) => {
      try {
        if (signal.sdp?.type === "offer") {
          liaison?.pc.close();
          const pc = new RTCPeerConnection({ iceServers: SERVEURS });
          const l = { pc, attente: [] as RTCIceCandidateInit[], de: signal.de };
          liaison = l;
          pc.ontrack = (e) => onFlux(e.streams[0] || new MediaStream([e.track]));
          pc.onicecandidate = (e) => {
            if (e.candidate) envoyer({ a: signal.de, ice: e.candidate.toJSON() });
          };
          pc.onconnectionstatechange = () => {
            if ((pc.connectionState === "failed" || pc.connectionState === "closed") && liaison?.pc === pc) fermer();
          };
          await appliquerSignal(pc, l.attente, signal);
          const reponse = await pc.createAnswer();
          await pc.setLocalDescription(reponse);
          envoyer({ a: signal.de, sdp: { type: reponse.type, sdp: reponse.sdp || "" } });
        } else if (liaison && signal.de === liaison.de) {
          await appliquerSignal(liaison.pc, liaison.attente, signal);
        }
      } catch {
        fermer();
      }
    },
    arreter: fermer,
  };
}

// Places du guide dans chaque piece, gardees sur son appareil d'une visite a l'autre.
const CLE_PLACES = "h360-places-guide";
export function placesMemorisees(): Record<string, number> {
  try {
    const o = JSON.parse(localStorage.getItem(CLE_PLACES) || "{}");
    const places: Record<string, number> = {};
    for (const [url, yaw] of Object.entries(o)) if (typeof yaw === "number" && Number.isFinite(yaw)) places[url] = yaw;
    return places;
  } catch {
    return {};
  }
}
export function memoriserPlaces(places: Record<string, number>) {
  try {
    localStorage.setItem(CLE_PLACES, JSON.stringify(places));
  } catch {
    // sans consequence
  }
}
