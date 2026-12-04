import { NextResponse } from "next/server";
import { clientServiceRole } from "@/lib/adminServeur";
import { profilDepuisJeton } from "@/lib/permissions";
import { pushConfigure } from "@/lib/notificationsServeur";
import { notifierMessage, notifierNouveauBien, notifierNouvelleReservation, notifierStatutReservation } from "@/lib/evenementsNotifications";

// Le site signale un evenement ; le serveur verifie qui le demande, relit tout dans la base
// (rien n'est pris tel quel du navigateur) et envoie les notifications correspondantes.
export async function POST(request: Request) {
  if (!pushConfigure()) return NextResponse.json({ succes: false, raison: "Cles VAPID absentes." });
  try {
    const { type, id, typeBien } = await request.json();
    if (typeof id !== "string" || !id || id.length > 100) return NextResponse.json({ erreur: "id invalide." }, { status: 400 });
    const base = clientServiceRole();
    const jeton = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");

    if (type === "nouvelle_reservation") {
      return NextResponse.json({ envoyes: await notifierNouvelleReservation(base, id) });
    }

    if (type === "message") {
      if (!jeton) return NextResponse.json({ erreur: "Connexion requise." }, { status: 401 });
      const { data } = await base.auth.getUser(jeton);
      if (!data.user) return NextResponse.json({ erreur: "Session expiree." }, { status: 401 });
      const { data: conv } = await base.from("conversations").select("client_id").eq("id", id).maybeSingle();
      if (!conv) return NextResponse.json({ erreur: "Conversation introuvable." }, { status: 404 });
      if (conv.client_id !== data.user.id) {
        const profil = await profilDepuisJeton(jeton).catch(() => null);
        if (!profil || !profil.actif || profil.role !== "principal") return NextResponse.json({ erreur: "Refuse." }, { status: 403 });
      }
      return NextResponse.json({ envoyes: await notifierMessage(base, id) });
    }

    // Evenements reserves a l'administration.
    const profil = jeton ? await profilDepuisJeton(jeton).catch(() => null) : null;
    if (!profil || !profil.actif) return NextResponse.json({ erreur: "Reserve aux administrateurs." }, { status: 401 });

    if (type === "nouveau_bien" && (typeBien === "maison" || typeBien === "salle" || typeBien === "hotel")) {
      return NextResponse.json({ envoyes: await notifierNouveauBien(base, typeBien, id) });
    }
    if (type === "statut_reservation") {
      return NextResponse.json({ envoyes: await notifierStatutReservation(base, id) });
    }
    return NextResponse.json({ erreur: "Evenement inconnu." }, { status: 400 });
  } catch (e) {
    return NextResponse.json({ erreur: String(e) }, { status: 500 });
  }
}
