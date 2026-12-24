"use client";

// Video du guide en direct (visite accompagnee) : la camera et le micro du guide partent
// directement vers chaque invite (WebRTC, sans serveur video), dans un seul sens.
// Prevu pour les petits groupes : MAX_SPECTATEURS invites au plus.
// La mise en relation passe par le canal de la visite (lib/visiteEnsemble.ts, evenement "camsig").
import type { SignalCamera } from "./visiteEnsemble";

export const MAX_SPECTATEURS = 8;
const SERVEURS = [{ urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] }];

type Envoyer = (signal: Omit<SignalCamera, "de">) => void;

// Camera du guide : de preference debout et en hauteur (telephone tenu droit).
export async function ouvrirCamera(): Promise<MediaStream> {
  return navigator.mediaDevices.getUserMedia({
    video: { facingMode: "user", width: { ideal: 720 }, height: { ideal: 1280 }, frameRate: { ideal: 24, max: 30 } },
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  });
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
export function diffuserCamera(flux: MediaStream, envoyer: Envoyer) {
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
