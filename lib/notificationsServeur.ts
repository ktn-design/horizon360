// Envoi des notifications Web Push (serveur uniquement : routes app/api).
// Cles VAPID : variables d'environnement NEXT_PUBLIC_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUJET.
import webpush from "web-push";
import type { SupabaseClient } from "@supabase/supabase-js";

export interface ContenuNotification {
  titre: string;
  corps: string;
  url: string;
  // Meme etiquette = la nouvelle notification remplace l'ancienne (ex. une conversation).
  etiquette?: string;
  image?: string;
}

interface Abonnement {
  endpoint: string;
  p256dh: string;
  auth: string;
  langue: "fr" | "en";
}

let configure = false;
export function pushConfigure(): boolean {
  if (configure) return true;
  const publique = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privee = process.env.VAPID_PRIVATE_KEY;
  if (!publique || !privee) return false;
  webpush.setVapidDetails(process.env.VAPID_SUJET || "mailto:contact@hrz360.com", publique, privee);
  configure = true;
  return true;
}

// Envoie a chaque abonne le texte dans sa langue. Les abonnements expires (appareil
// desinstalle, autorisation retiree) sont supprimes.
export async function envoyerNotifications(
  base: SupabaseClient,
  abonnes: Abonnement[],
  contenu: (langue: "fr" | "en") => ContenuNotification
): Promise<number> {
  if (!pushConfigure() || abonnes.length === 0) return 0;
  const expires: string[] = [];
  let envoyes = 0;
  await Promise.all(
    abonnes.map(async (a) => {
      try {
        await webpush.sendNotification(
          { endpoint: a.endpoint, keys: { p256dh: a.p256dh, auth: a.auth } },
          JSON.stringify(contenu(a.langue === "en" ? "en" : "fr")),
          { TTL: 60 * 60 * 24 }
        );
        envoyes++;
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) expires.push(a.endpoint);
      }
    })
  );
  if (expires.length) await base.from("push_abonnements").delete().in("endpoint", expires);
  return envoyes;
}

// true la premiere fois pour cette cle, false si deja notifie.
export async function premiereFois(base: SupabaseClient, cle: string): Promise<boolean> {
  const { error } = await base.from("notifications_envoyees").insert({ cle });
  return !error;
}

export const COLONNES_ABONNE = "endpoint, p256dh, auth, langue";
