// Qui recoit quelle notification (serveur uniquement).
import type { SupabaseClient } from "@supabase/supabase-js";
import { COLONNES_ABONNE, envoyerNotifications, premiereFois } from "./notificationsServeur";

const TABLES = { maison: "maisons", salle: "salles", hotel: "hotels" } as const;
type TypeBien = keyof typeof TABLES;

const NOMS: Record<TypeBien, { fr: string; en: string }> = {
  maison: { fr: "Nouvelle maison", en: "New house" },
  salle: { fr: "Nouvelle salle de fête", en: "New event venue" },
  hotel: { fr: "Nouvel hôtel", en: "New hotel" },
};

function court(texte: string, n = 120) {
  return texte.length > n ? texte.slice(0, n - 1) + "…" : texte;
}

// Nouveau bien publie : visiteurs abonnes aux nouveautes, filtres par type et par ville.
export async function notifierNouveauBien(base: SupabaseClient, type: TypeBien, id: string): Promise<number> {
  const { data: bien } = await base.from(TABLES[type]).select("*").eq("id", id).maybeSingle();
  if (!bien || (bien.statut && bien.statut !== "disponible")) return 0;
  if (!(await premiereFois(base, "bien:" + type + ":" + id))) return 0;

  const ville = String(bien.ville || "").trim().toLowerCase();
  const { data: abonnes } = await base
    .from("push_abonnements")
    .select("endpoint, p256dh, auth, langue, types, villes")
    .eq("nouveautes", true)
    .contains("types", [type]);
  const cibles = (abonnes || []).filter((a) => !a.villes?.length || (!!ville && a.villes.some((v: string) => ville.includes(v) || v.includes(ville))));
  const prix = typeof bien.prix === "number" && bien.prix > 0 ? " · " + bien.prix.toLocaleString("fr-FR") + " $" : "";
  return envoyerNotifications(base, cibles, (l) => ({
    titre: "🏠 " + NOMS[type][l] + (bien.ville ? " · " + bien.ville : ""),
    corps: court((bien.titre || "") + prix),
    url: "/" + TABLES[type] + "/" + id,
    etiquette: "bien-" + id,
    image: Array.isArray(bien.photos) && bien.photos[0] ? bien.photos[0] : undefined,
  }));
}

// Nouveau message : au client si l'admin a ecrit, aux administrateurs principaux sinon.
export async function notifierMessage(base: SupabaseClient, conversationId: string): Promise<number> {
  const { data: conv } = await base.from("conversations").select("*").eq("id", conversationId).maybeSingle();
  if (!conv) return 0;
  const { data: msg } = await base
    .from("messages_conversation")
    .select("*")
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!msg || !(await premiereFois(base, "msg:" + msg.id))) return 0;

  const texte = msg.contenu ? court(msg.contenu) : msg.piece_jointe ? "📎 " + (msg.piece_jointe.nom || "") : "";
  if (msg.auteur === "admin") {
    const { data: abonnes } = await base.from("push_abonnements").select(COLONNES_ABONNE).eq("user_id", conv.client_id);
    return envoyerNotifications(base, abonnes || [], (l) => ({
      titre: "💬 Horizon 360 · " + (l === "en" ? "New message" : "Nouveau message"),
      corps: texte,
      url: "/mon-compte?onglet=messages&c=" + conversationId,
      etiquette: "conv-" + conversationId,
    }));
  }
  const { data: admins } = await base.from("push_abonnements").select(COLONNES_ABONNE).eq("est_admin", true);
  return envoyerNotifications(base, admins || [], () => ({
    titre: "💬 " + (conv.client_nom || conv.client_email) + " · " + court(conv.sujet || "", 40),
    corps: texte,
    url: "/admin/messages",
    etiquette: "conv-" + conversationId,
  }));
}

// Nouvelle demande de reservation : administrateurs principaux.
export async function notifierNouvelleReservation(base: SupabaseClient, id: string): Promise<number> {
  const { data: r } = await base.from("reservations").select("*").eq("id", id).maybeSingle();
  if (!r) return 0;
  // Seulement pour une reservation toute recente (l'identifiant est l'heure de creation).
  const age = Date.now() - Number(r.id);
  if (!(age >= 0 && age < 15 * 60 * 1000)) return 0;
  if (!(await premiereFois(base, "resa:" + id + ":nouvelle"))) return 0;
  const { data: bien } = await base.from(TABLES[r.type_bien as TypeBien] || "maisons").select("titre").eq("id", r.bien_id).maybeSingle();
  const { data: admins } = await base.from("push_abonnements").select(COLONNES_ABONNE).eq("est_admin", true);
  return envoyerNotifications(base, admins || [], () => ({
    titre: "📅 Nouvelle réservation" + (bien?.titre ? " · " + court(bien.titre, 40) : ""),
    corps: r.nom_client + " · " + r.date_debut + (r.date_fin && r.date_fin !== r.date_debut ? " → " + r.date_fin : "") + (r.creneau ? " (" + r.creneau + ")" : ""),
    url: "/admin/reservations",
    etiquette: "resa-" + id,
  }));
}

// Reservation confirmee ou refusee : appareils du client (meme adresse email).
export async function notifierStatutReservation(base: SupabaseClient, id: string): Promise<number> {
  const { data: r } = await base.from("reservations").select("*").eq("id", id).maybeSingle();
  if (!r || (r.statut !== "confirmee" && r.statut !== "refusee")) return 0;
  if (!(await premiereFois(base, "resa:" + id + ":" + r.statut))) return 0;
  const { data: abonnes } = await base.from("push_abonnements").select(COLONNES_ABONNE).eq("email", String(r.email_client || "").trim().toLowerCase());
  const confirmee = r.statut === "confirmee";
  return envoyerNotifications(base, abonnes || [], (l) => ({
    titre: confirmee ? (l === "en" ? "✅ Booking confirmed" : "✅ Réservation confirmée") : l === "en" ? "Booking not confirmed" : "Réservation non confirmée",
    corps:
      (l === "en" ? "Your booking from " : "Votre réservation du ") +
      r.date_debut +
      (confirmee ? (l === "en" ? " is confirmed. See you soon!" : " est confirmée. À bientôt !") : l === "en" ? " could not be confirmed. Contact us to choose another date." : " n'a pas pu être confirmée. Contactez-nous pour une autre date."),
    url: "/mon-compte?onglet=reservations",
    etiquette: "resa-" + id,
  }));
}
