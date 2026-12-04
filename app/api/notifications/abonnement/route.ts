import { NextResponse } from "next/server";
import { clientServiceRole } from "@/lib/adminServeur";
import { profilDepuisJeton } from "@/lib/permissions";

// Abonnement d'un appareil aux notifications (bouton 🔔 du site).
// Le compte connecte (facultatif) est lu depuis le jeton : jamais depuis le corps de la requete.

function nettoyerListe(v: unknown, permis?: string[]): string[] {
  if (!Array.isArray(v)) return [];
  return [...new Set(v.filter((x): x is string => typeof x === "string").map((x) => x.trim().toLowerCase()).filter(Boolean))]
    .filter((x) => !permis || permis.includes(x))
    .slice(0, 20)
    .map((x) => x.slice(0, 60));
}

async function lireCompte(request: Request) {
  const jeton = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!jeton) return { userId: null, email: null, estAdmin: false };
  const base = clientServiceRole();
  const { data } = await base.auth.getUser(jeton);
  if (!data.user) return { userId: null, email: null, estAdmin: false };
  const profil = await profilDepuisJeton(jeton).catch(() => null);
  return { userId: data.user.id, email: data.user.email?.toLowerCase() || null, estAdmin: !!profil && profil.actif && profil.role === "principal" };
}

export async function POST(request: Request) {
  try {
    const corps = await request.json();
    const ab = corps?.abonnement;
    if (!ab?.endpoint || !ab?.keys?.p256dh || !ab?.keys?.auth || !/^https:\/\//.test(ab.endpoint)) {
      return NextResponse.json({ erreur: "Abonnement invalide." }, { status: 400 });
    }
    const compte = await lireCompte(request);
    const base = clientServiceRole();
    const { error } = await base.from("push_abonnements").upsert({
      endpoint: String(ab.endpoint).slice(0, 1000),
      p256dh: String(ab.keys.p256dh).slice(0, 200),
      auth: String(ab.keys.auth).slice(0, 200),
      user_id: compte.userId,
      email: compte.email,
      est_admin: compte.estAdmin,
      langue: corps.langue === "en" ? "en" : "fr",
      nouveautes: corps.nouveautes !== false,
      types: nettoyerListe(corps.types, ["maison", "salle", "hotel"]),
      villes: nettoyerListe(corps.villes),
      updated_at: new Date().toISOString(),
    });
    if (error) {
      const manque = /push_abonnements/.test(error.message);
      return NextResponse.json({ erreur: manque ? "Notifications pas encore activees (migration 20261213_notifications.sql)." : error.message }, { status: 500 });
    }
    return NextResponse.json({ succes: true, admin: compte.estAdmin });
  } catch (e) {
    return NextResponse.json({ erreur: String(e) }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const { endpoint } = await request.json();
    if (!endpoint) return NextResponse.json({ erreur: "endpoint manquant." }, { status: 400 });
    await clientServiceRole().from("push_abonnements").delete().eq("endpoint", endpoint);
    return NextResponse.json({ succes: true });
  } catch (e) {
    return NextResponse.json({ erreur: String(e) }, { status: 500 });
  }
}
