// Notifications sur le telephone et l'ordinateur (navigateur) : activation et preferences.
// Le serveur : app/api/notifications (abonnement, evenement) et public/sw.js.
import { supabase } from "./supabase";

export interface PreferencesNotifications {
  nouveautes: boolean;
  types: ("maison" | "salle" | "hotel")[];
  villes: string[];
}

export const PREFERENCES_PAR_DEFAUT: PreferencesNotifications = { nouveautes: true, types: ["maison", "salle", "hotel"], villes: [] };
const CLE_PREFERENCES = "h360-notifications";

export function notificationsPrisesEnCharge(): boolean {
  return typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window && !!process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
}

// iPhone / iPad : les notifications ne marchent qu'apres « Ajouter a l'ecran d'accueil ».
export function iosHorsEcranAccueil(): boolean {
  if (typeof window === "undefined") return false;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const installe = window.matchMedia?.("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone;
  return ios && !installe;
}

export function lirePreferences(): PreferencesNotifications {
  try {
    const p = JSON.parse(localStorage.getItem(CLE_PREFERENCES) || "null");
    return p ? { ...PREFERENCES_PAR_DEFAUT, ...p } : PREFERENCES_PAR_DEFAUT;
  } catch {
    return PREFERENCES_PAR_DEFAUT;
  }
}

function base64VersOctets(base64: string): Uint8Array<ArrayBuffer> {
  const remplissage = "=".repeat((4 - (base64.length % 4)) % 4);
  const brut = atob((base64 + remplissage).replace(/-/g, "+").replace(/_/g, "/"));
  const octets = new Uint8Array(new ArrayBuffer(brut.length));
  for (let i = 0; i < brut.length; i++) octets[i] = brut.charCodeAt(i);
  return octets;
}

async function enregistrement() {
  return navigator.serviceWorker.register("/sw.js");
}

export async function abonnementActuel(): Promise<PushSubscription | null> {
  if (!notificationsPrisesEnCharge()) return null;
  const reg = await navigator.serviceWorker.getRegistration("/sw.js");
  return reg ? reg.pushManager.getSubscription() : null;
}

async function entetes(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  const jeton = data.session?.access_token;
  return { "Content-Type": "application/json", ...(jeton ? { Authorization: "Bearer " + jeton } : {}) };
}

// Demande l'autorisation (si besoin), abonne l'appareil et enregistre les preferences.
export async function activerNotifications(preferences: PreferencesNotifications, langue: "fr" | "en"): Promise<void> {
  if (!notificationsPrisesEnCharge()) throw new Error("non_pris_en_charge");
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error("refuse");
  const reg = await enregistrement();
  await navigator.serviceWorker.ready;
  let abonnement = await reg.pushManager.getSubscription();
  if (!abonnement) {
    abonnement = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: base64VersOctets(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY as string),
    });
  }
  const reponse = await fetch("/api/notifications/abonnement", {
    method: "POST",
    headers: await entetes(),
    body: JSON.stringify({ abonnement: abonnement.toJSON(), langue, ...preferences }),
  });
  if (!reponse.ok) {
    const r = await reponse.json().catch(() => ({}));
    throw new Error(r.erreur || "erreur");
  }
  localStorage.setItem(CLE_PREFERENCES, JSON.stringify(preferences));
}

export async function desactiverNotifications(): Promise<void> {
  const abonnement = await abonnementActuel();
  if (!abonnement) return;
  await fetch("/api/notifications/abonnement", {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ endpoint: abonnement.endpoint }),
  }).catch(() => {});
  await abonnement.unsubscribe();
}

// Apres connexion / deconnexion : rattache l'abonnement existant au bon compte.
export async function resynchroniserAbonnement(langue: "fr" | "en"): Promise<void> {
  const abonnement = await abonnementActuel();
  if (!abonnement || Notification.permission !== "granted") return;
  await fetch("/api/notifications/abonnement", {
    method: "POST",
    headers: await entetes(),
    body: JSON.stringify({ abonnement: abonnement.toJSON(), langue, ...lirePreferences() }),
  }).catch(() => {});
}

// Signale un evenement au serveur (sans attendre, sans bloquer l'utilisateur en cas d'erreur).
export function signalerEvenement(evenement: { type: "nouveau_bien"; typeBien: "maison" | "salle" | "hotel"; id: string } | { type: "message" | "nouvelle_reservation" | "statut_reservation"; id: string }) {
  entetes()
    .then((h) => fetch("/api/notifications/evenement", { method: "POST", headers: h, body: JSON.stringify(evenement), keepalive: true }))
    .catch(() => {});
}
