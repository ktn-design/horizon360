import { Reservation, getHotelParId, getSalleParId, getChambreParId } from "./store";
import { genererPdfConfirmation, LigneInfo } from "./pdf";
import { envoyerEmailAvecPieceJointe } from "./resendServeur";

function libelleTypeLit(typeLit: string): string {
  if (typeLit === "queen") return "Queen size";
  if (typeLit === "king") return "King size";
  if (typeLit === "jumeaux") return "Lits jumeaux";
  return "";
}

function libelleCreneau(creneau: string): string {
  if (creneau === "matin") return "Matin / Morning";
  if (creneau === "apres_midi") return "Après-midi / Afternoon";
  if (creneau === "journee") return "Journée complète / Full day";
  return creneau;
}

// "2026-12-10" -> "jeu. 10 déc. 2026"
function dateLisible(iso: string): string {
  const d = new Date(iso + "T12:00:00Z");
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

async function recupererLogo(origine: string): Promise<Buffer | undefined> {
  try {
    const reponse = await fetch(origine + "/logo-horizon360-icone.png");
    if (!reponse.ok) return undefined;
    const arrayBuffer = await reponse.arrayBuffer();
    return Buffer.from(arrayBuffer);
  } catch {
    return undefined;
  }
}

// Construit le PDF de confirmation et l'envoie par email au client, pour une reservation
// hotel ou salle deja "confirmee" - que ce soit via le paiement Stripe ou une confirmation
// manuelle par l'admin (payer sur place).
export async function envoyerConfirmationReservation(reservation: Reservation, payeEnLigne: boolean, origine: string) {
  let nomBien = "";
  let nomChambre: string | undefined;
  let typeLit: string | undefined;
  let capaciteChambre: number | undefined;
  let estSuite: boolean | undefined;
  const commodites: string[] = [];
  const sejour: LigneInfo[] = [];

  if (reservation.typeBien === "hotel") {
    const hotel = await getHotelParId(reservation.bienId);
    nomBien = hotel?.titre || "Hotel";

    let climatisation = hotel?.climatisation;
    if (reservation.chambreId) {
      const chambre = await getChambreParId(reservation.chambreId);
      if (chambre) {
        nomChambre = chambre.nom;
        if (chambre.typeLit) typeLit = libelleTypeLit(chambre.typeLit);
        capaciteChambre = chambre.capacite;
        estSuite = chambre.estSuite;
        climatisation = chambre.climatisation;
      }
    }

    if (hotel?.wifi) commodites.push("Wifi");
    if (hotel?.parking) commodites.push("Parking");
    if (hotel?.restaurant) commodites.push("Restaurant");
    if (climatisation) commodites.push("Climatisation / A/C");

    sejour.push({ label: "Arrivée", labelEn: "Check-in", valeur: dateLisible(reservation.dateDebut) });
    sejour.push({ label: "Départ", labelEn: "Check-out", valeur: dateLisible(reservation.dateFin) });
    const nuits = Math.round((Date.parse(reservation.dateFin) - Date.parse(reservation.dateDebut)) / 86400000);
    if (nuits > 0) sejour.push({ label: "Durée", labelEn: "Stay", valeur: nuits + (nuits > 1 ? " nuits / nights" : " nuit / night") });
  } else {
    const salle = await getSalleParId(reservation.bienId);
    nomBien = salle?.titre || "Salle";

    if (salle?.wifi) commodites.push("Wifi");
    if (salle?.climatisation) commodites.push("Climatisation / A/C");
    if (salle?.sonorisation) commodites.push("Sonorisation / Sound system");
    if (salle?.eclairageEvenementiel) commodites.push("Éclairage événementiel / Event lighting");
    if (salle?.cuisine) commodites.push("Cuisine / Kitchen");
    if (salle?.parking) commodites.push("Parking");

    sejour.push({ label: "Date", labelEn: "Date", valeur: dateLisible(reservation.dateDebut) });
    if (reservation.creneau) sejour.push({ label: "Créneau", labelEn: "Time slot", valeur: libelleCreneau(reservation.creneau) });
  }

  const logoBuffer = await recupererLogo(origine);

  const pdfBuffer = await genererPdfConfirmation({
    numeroConfirmation: reservation.id,
    nomClient: reservation.nomClient,
    emailClient: reservation.emailClient,
    telephoneClient: reservation.telephoneClient,
    nomBien,
    typeBien: reservation.typeBien,
    nomChambre,
    typeLit,
    capaciteChambre,
    estSuite,
    commodites,
    dateReservation: new Date(),
    sejour,
    montant: reservation.montant || 0,
    extras: reservation.extras,
    nombrePersonnes: reservation.nombrePersonnes,
    payeEnLigne,
    logoBuffer,
  });

  await envoyerEmailAvecPieceJointe({
    destinataire: reservation.emailClient,
    sujet: "Réservation confirmée / Booking confirmed - Horizon 360",
    contenu: emailConfirmation(reservation.nomClient, nomBien + (nomChambre ? " - " + nomChambre : ""), reservation.id),
    piecesJointes: [{ nomFichier: "confirmation-" + reservation.id + ".pdf", contenu: pdfBuffer }],
  });
}

function echapperHtml(t: string): string {
  return t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function emailConfirmation(nomClient: string, bien: string, numero: string): string {
  const nom = echapperHtml(nomClient);
  const b = echapperHtml(bien);
  return (
    '<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;color:#0f172a">' +
    '<div style="background:#0b2447;color:#ffffff;padding:20px 24px;border-bottom:4px solid #0ea5c6">' +
    '<div style="font-size:20px;font-weight:bold;letter-spacing:1px">HORIZON 360</div>' +
    '<div style="font-size:12px;color:#a5e9f7">Réservation confirmée · Booking confirmed</div></div>' +
    '<div style="padding:24px;background:#ffffff">' +
    "<p>Bonjour " + nom + ",</p>" +
    "<p>Votre réservation pour <strong>" + b + "</strong> est confirmée (N° " + echapperHtml(numero) + ").</p>" +
    "<p>Vous trouverez votre confirmation officielle en pièce jointe (PDF). Présentez-la à votre arrivée.</p>" +
    '<hr style="border:0;border-top:1px solid #e2e8f0;margin:20px 0">' +
    '<p style="color:#475569">Hello ' + nom + ", your booking for <strong>" + b + "</strong> is confirmed. Your official confirmation is attached (PDF); please show it on arrival.</p>" +
    '<p style="margin-top:24px">Merci de votre confiance · Thank you<br><strong>Horizon 360</strong> · <a href="https://www.hrz360.com" style="color:#0b2447">www.hrz360.com</a></p>' +
    "</div></div>"
  );
}
