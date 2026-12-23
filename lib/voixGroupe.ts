"use client";

// Voix de la visite groupee, jusqu'a 5 personnes : chaque navigateur parle directement aux
// autres (WebRTC, sans serveur de son). Les messages de mise en relation passent par le canal
// du groupe (lib/groupeHologramme.ts). Au-dela de 5 personnes : un appel WhatsApp a cote.
import type { MembreGroupe, SignalVoix } from "./groupeHologramme";

const SERVEURS = [{ urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] }];

interface Liaison {
  pc: RTCPeerConnection;
  son: HTMLAudioElement;
  attente: RTCIceCandidateInit[];
}

export interface VoixGroupe {
  activer: () => Promise<void>;
  desactiver: () => void;
  micro: () => boolean;
  basculerMicro: () => void;
  majMembres: (membres: MembreGroupe[]) => void;
  recevoir: (signal: SignalVoix) => void;
}

export function creerVoix(monId: string, envoyer: (signal: Omit<SignalVoix, "de">) => void): VoixGroupe {
  let flux: MediaStream | null = null;
  let membres: MembreGroupe[] = [];
  const liaisons = new Map<string, Liaison>();

  function fermer(id: string) {
    const l = liaisons.get(id);
    if (!l) return;
    l.pc.close();
    l.son.srcObject = null;
    liaisons.delete(id);
  }

  function nouvelleLiaison(id: string): Liaison {
    fermer(id);
    const pc = new RTCPeerConnection({ iceServers: SERVEURS });
    const son = new Audio();
    son.autoplay = true;
    const liaison: Liaison = { pc, son, attente: [] };
    flux?.getTracks().forEach((piste) => pc.addTrack(piste, flux!));
    pc.ontrack = (e) => {
      son.srcObject = e.streams[0] || new MediaStream([e.track]);
      son.play().catch(() => {});
    };
    pc.onicecandidate = (e) => {
      if (e.candidate) envoyer({ a: id, ice: e.candidate.toJSON() });
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "failed") fermer(id);
    };
    liaisons.set(id, liaison);
    return liaison;
  }

  async function appeler(id: string) {
    const { pc } = nouvelleLiaison(id);
    const offre = await pc.createOffer();
    await pc.setLocalDescription(offre);
    envoyer({ a: id, sdp: { type: offre.type, sdp: offre.sdp || "" } });
  }

  // Une liaison par paire de personnes qui ont la voix ; c'est le plus petit identifiant qui appelle.
  function relier() {
    const avecVoix = new Set(membres.filter((m) => m.voix && m.id !== monId).map((m) => m.id));
    for (const id of [...liaisons.keys()]) if (!flux || !avecVoix.has(id)) fermer(id);
    if (!flux) return;
    for (const id of avecVoix) {
      const l = liaisons.get(id);
      if (monId < id && (!l || l.pc.connectionState === "closed")) appeler(id).catch(() => fermer(id));
    }
  }

  return {
    activer: async () => {
      if (flux) return;
      flux = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      relier();
    },
    desactiver: () => {
      flux?.getTracks().forEach((p) => p.stop());
      flux = null;
      relier();
    },
    micro: () => !!flux && flux.getAudioTracks().some((p) => p.enabled),
    basculerMicro: () => {
      const pistes = flux?.getAudioTracks() || [];
      const ouvert = pistes.some((p) => p.enabled);
      pistes.forEach((p) => (p.enabled = !ouvert));
    },
    majMembres: (liste) => {
      membres = liste;
      relier();
    },
    recevoir: async (signal) => {
      if (!flux) return;
      try {
        if (signal.sdp?.type === "offer") {
          const l = nouvelleLiaison(signal.de);
          await l.pc.setRemoteDescription(signal.sdp);
          for (const c of l.attente.splice(0)) await l.pc.addIceCandidate(c).catch(() => {});
          const reponse = await l.pc.createAnswer();
          await l.pc.setLocalDescription(reponse);
          envoyer({ a: signal.de, sdp: { type: reponse.type, sdp: reponse.sdp || "" } });
        } else if (signal.sdp?.type === "answer") {
          const l = liaisons.get(signal.de);
          if (!l || l.pc.signalingState !== "have-local-offer") return;
          await l.pc.setRemoteDescription(signal.sdp);
          for (const c of l.attente.splice(0)) await l.pc.addIceCandidate(c).catch(() => {});
        } else if (signal.ice) {
          const l = liaisons.get(signal.de);
          if (!l) return;
          if (l.pc.remoteDescription) await l.pc.addIceCandidate(signal.ice).catch(() => {});
          else l.attente.push(signal.ice);
        }
      } catch {
        fermer(signal.de);
      }
    },
  };
}
