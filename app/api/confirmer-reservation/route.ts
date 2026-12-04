import { NextResponse } from "next/server";
import { dbVersReservation } from "@/lib/store";
import { envoyerConfirmationReservation } from "@/lib/confirmation";
import { clientServiceRole, exigerPrincipal } from "@/lib/adminServeur";
import { notifierStatutReservation } from "@/lib/evenementsNotifications";

// Confirmation d'une reservation par l'administrateur principal (Admin > Reservations) :
// statut « confirmee », email de confirmation avec le PDF, notification au client.
export async function POST(request: Request) {
  const acces = await exigerPrincipal(request);
  if ("reponse" in acces) return acces.reponse;

  try {
    const { id } = await request.json();
    if (typeof id !== "string" || !id) return NextResponse.json({ erreur: "id manquant." }, { status: 400 });

    const base = clientServiceRole();
    const { data, error } = await base.from("reservations").update({ statut: "confirmee" }).eq("id", id).select().maybeSingle();
    if (error) return NextResponse.json({ erreur: error.message }, { status: 500 });
    if (!data) return NextResponse.json({ erreur: "Reservation introuvable." }, { status: 404 });
    const reservation = dbVersReservation(data);

    // Notification « reservation confirmee » sur les appareils du client (si abonne).
    try {
      await notifierStatutReservation(base, id);
    } catch {}

    const origine = new URL(request.url).origin;
    await envoyerConfirmationReservation(reservation, false, origine);

    return NextResponse.json({ succes: true });
  } catch (error) {
    return NextResponse.json({ erreur: String(error) }, { status: 500 });
  }
}
