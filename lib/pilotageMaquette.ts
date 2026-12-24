"use client";

// Pilotage de l'hologramme par un agent : l'agent tourne et zoome la maquette sur son
// telephone ou son ordinateur, et l'hologramme du client (casque) suit en direct.
// Messages instantanes Supabase (« Realtime broadcast », comme la visite accompagnee) :
// rien n'est enregistre. Le client rejoint l'agent avec un code a 4 chiffres.
import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "./supabase";
import { lireFleche, type Fleche, type TableauFleches } from "./flechesMaquette";

// Point de vue de l'agent (camera de model-viewer) : angle horizontal (theta), angle depuis
// le dessus (phi, PI/2 = a l'horizontale), zoom (1 = vue de depart, 2 = deux fois plus pres).
export interface EtatPilotage {
  theta: number;
  phi: number;
  zoom: number;
  // Point vise par l'agent (coordonnees du fichier) : quand il zoome vers la toiture, le casque
  // zoome vers la toiture aussi (et non vers le centre de la maquette).
  cible?: number[];
}

// Dernier etat recu, lu par l'hologramme a chaque image (numero : change a chaque message).
export interface PiloteHologramme {
  etat: EtatPilotage | null;
  numero: number;
  // L'agent a termine la visite guidee.
  fin?: boolean;
  // Fleches posees par l'agent ou par le client, et envoi d'une fleche du client.
  fleches?: TableauFleches;
  envoyerFleche?: (f: Omit<Fleche, "recu">) => void;
}

export function nouveauCodePilotage(): string {
  const n = crypto.getRandomValues(new Uint16Array(1))[0] % 9000;
  return String(1000 + n);
}

// Le canal depend de la maquette ET du code : un code ne relie que les personnes qui
// regardent la meme maquette.
// Empreinte courte de l'adresse de la maquette (aussi utilisee par la visite groupee).
export function empreinteMaquette(url: string) {
  let h = 5381;
  for (let i = 0; i < url.length; i++) h = ((h * 33) ^ url.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

function nomCanal(url: string, code: string) {
  return "maquette-pilote-" + empreinteMaquette(url) + "-" + code;
}

type Role = { role: "agent" | "client" };

function roles(canal: RealtimeChannel): Role[] {
  return Object.values(canal.presenceState<Role>())
    .map((liste) => liste[0])
    .filter(Boolean);
}

export function presenterMaquette(
  url: string,
  code: string,
  rappels: { onClients: (nombre: number) => void; onArrivee: () => void },
  fleches?: TableauFleches
): { envoyer: (etat: EtatPilotage) => void; envoyerFleche: (f: Omit<Fleche, "recu">) => void; arreter: () => void } {
  const canal = supabase.channel(nomCanal(url, code), {
    config: { broadcast: { self: false }, presence: { key: crypto.randomUUID() } },
  });
  canal
    .on("broadcast", { event: "fleche" }, ({ payload }) => {
      const f = lireFleche(payload);
      if (f) fleches?.ajouter(f);
    })
    .on("presence", { event: "sync" }, () => rappels.onClients(roles(canal).filter((r) => r.role === "client").length))
    .on("presence", { event: "join" }, () => rappels.onArrivee())
    .subscribe((statut) => {
      if (statut === "SUBSCRIBED") canal.track({ role: "agent" }).catch(() => {});
    });
  return {
    envoyer: (etat) => {
      canal.send({ type: "broadcast", event: "vue", payload: etat }).catch(() => {});
    },
    envoyerFleche: (f) => {
      fleches?.ajouter(f);
      canal.send({ type: "broadcast", event: "fleche", payload: f }).catch(() => {});
    },
    arreter: () => {
      // Le client est prevenu que la visite guidee est terminee.
      canal
        .send({ type: "broadcast", event: "fin", payload: {} })
        .catch(() => {})
        .finally(() => {
          canal.untrack().catch(() => {});
          supabase.removeChannel(canal).catch(() => {});
        });
    },
  };
}

export function suivreAgent(
  url: string,
  code: string,
  pilote: PiloteHologramme,
  rappels: { onAgent: (present: boolean) => void; onFin: () => void }
): () => void {
  const canal = supabase.channel(nomCanal(url, code), {
    config: { broadcast: { self: false }, presence: { key: crypto.randomUUID() } },
  });
  canal
    .on("broadcast", { event: "vue" }, ({ payload }) => {
      const e = payload as EtatPilotage;
      if (![e?.theta, e?.phi, e?.zoom].every((v) => typeof v === "number" && Number.isFinite(v))) return;
      const cible =
        Array.isArray(e.cible) && e.cible.length === 3 && e.cible.every((v) => typeof v === "number" && Number.isFinite(v)) ? e.cible : undefined;
      pilote.etat = { theta: e.theta, phi: e.phi, zoom: e.zoom, cible };
      pilote.numero++;
    })
    .on("broadcast", { event: "fleche" }, ({ payload }) => {
      const f = lireFleche(payload);
      if (f) pilote.fleches?.ajouter(f);
    })
    .on("broadcast", { event: "fin" }, () => {
      pilote.fin = true;
      rappels.onFin();
    })
    .on("presence", { event: "sync" }, () => rappels.onAgent(roles(canal).some((r) => r.role === "agent")))
    .subscribe((statut) => {
      if (statut === "SUBSCRIBED") canal.track({ role: "client" }).catch(() => {});
    });
  pilote.envoyerFleche = (f) => {
    pilote.fleches?.ajouter(f);
    canal.send({ type: "broadcast", event: "fleche", payload: f }).catch(() => {});
  };
  return () => {
    canal.untrack().catch(() => {});
    supabase.removeChannel(canal).catch(() => {});
  };
}
