"use client";

// Voix de la visite groupee : tout le monde peut ecouter, l'admin choisit qui parle (5 au plus en
// meme temps, voir MAX_VOIX). Chaque navigateur parle directement aux autres (WebRTC, sans serveur
// de son) : une liaison par paire de personnes qui ont le son et dont au moins une a la parole.
// Les messages de mise en relation passent par le canal du groupe (lib/groupeHologramme.ts).
import type { MembreGroupe, SignalVoix } from "./groupeHologramme";

const SERVEURS = [{ urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] }];

interface Liaison {
  pc: RTCPeerConnection;
  son: HTMLAudioElement;
  attente: RTCIceCandidateInit[];
  // Qui parlait quand la liaison a ete creee (moi, l'autre) : si ca change, on la refait.
  cle: string;
}

export interface VoixGroupe {
  // Active le son (et demande le micro une fois, pour pouvoir parler plus tard si l'admin le permet).
  activer: () => Promise<{ micro: boolean }>;
  desactiver: () => void;
  actif: () => boolean;
  // A la parole (choix de l'admin) et micro ouvert.
  peutParler: () => boolean;
  micro: () => boolean;
  basculerMicro: () => void;
  // Main levee pour demander la parole (dans le casque).
  mainLevee: () => boolean;
  leverMain: (levee: boolean) => void;
  majMembres: (membres: MembreGroupe[]) => void;
  recevoir: (signal: SignalVoix) => void;
}

export function creerVoix(
  monId: string,
  envoyer: (signal: Omit<SignalVoix, "de">) => void,
  orateur: (id: string) => boolean,
  changerMain: (levee: boolean) => void
): VoixGroupe {
  let actif = false;
  let flux: MediaStream | null = null;
  let membres: MembreGroupe[] = [];
  let main = false;
  const liaisons = new Map<string, Liaison>();

  function fermer(id: string) {
    const l = liaisons.get(id);
    if (!l) return;
    l.pc.close();
    l.son.srcObject = null;
    liaisons.delete(id);
  }

  const jeParle = () => !!flux && orateur(monId);
  const cleDe = (id: string) => (jeParle() ? "1" : "0") + (orateur(id) ? "1" : "0");

  function nouvelleLiaison(id: string, appelant: boolean): Liaison {
    fermer(id);
    const pc = new RTCPeerConnection({ iceServers: SERVEURS });
    const son = new Audio();
    son.autoplay = true;
    const liaison: Liaison = { pc, son, attente: [], cle: cleDe(id) };
    if (jeParle()) flux!.getAudioTracks().forEach((piste) => pc.addTrack(piste, flux!));
    else if (appelant) pc.addTransceiver("audio", { direction: "recvonly" });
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
    const { pc } = nouvelleLiaison(id, true);
    const offre = await pc.createOffer();
    await pc.setLocalDescription(offre);
    envoyer({ a: id, sdp: { type: offre.type, sdp: offre.sdp || "" } });
  }

  // Une liaison par paire (son active des deux cotes, au moins un orateur) ; le plus petit
  // identifiant appelle. Quand la parole change, la liaison est refaite.
  function relier() {
    const voulus = new Set(
      actif ? membres.filter((m) => m.voix && m.id !== monId && (jeParle() || orateur(m.id))).map((m) => m.id) : []
    );
    for (const [id, l] of [...liaisons]) if (!voulus.has(id) || l.cle !== cleDe(id)) fermer(id);
    for (const id of voulus) {
      if (monId < id && !liaisons.has(id)) appeler(id).catch(() => fermer(id));
    }
  }

  return {
    activer: async () => {
      if (actif) return { micro: !!flux };
      actif = true;
      try {
        flux = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      } catch {
        flux = null; // micro refuse : on ecoute seulement
      }
      relier();
      return { micro: !!flux };
    },
    desactiver: () => {
      actif = false;
      flux?.getTracks().forEach((p) => p.stop());
      flux = null;
      relier();
    },
    actif: () => actif,
    peutParler: () => jeParle(),
    micro: () => jeParle() && flux!.getAudioTracks().some((p) => p.enabled),
    basculerMicro: () => {
      const pistes = flux?.getAudioTracks() || [];
      const ouvert = pistes.some((p) => p.enabled);
      pistes.forEach((p) => (p.enabled = !ouvert));
    },
    mainLevee: () => main,
    leverMain: (levee) => {
      main = levee;
      changerMain(levee);
    },
    majMembres: (liste) => {
      membres = liste;
      if (main && orateur(monId)) {
        main = false; // la parole est donnee : la main se baisse
        changerMain(false);
      }
      relier();
    },
    recevoir: async (signal) => {
      if (!actif) return;
      try {
        if (signal.sdp?.type === "offer") {
          const l = nouvelleLiaison(signal.de, false);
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
