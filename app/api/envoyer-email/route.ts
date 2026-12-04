import { Resend } from "resend";
import { NextResponse } from "next/server";
import { profilDepuisJeton } from "@/lib/permissions";

const resend = new Resend(process.env.RESEND_API_KEY);

// Envoi d'un email au nom de Horizon 360 : RESERVE aux administrateurs connectes
// (sinon n'importe qui pourrait envoyer des emails depuis contact@hrz360.com).
export async function POST(request: Request) {
  const jeton = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const profil = jeton ? await profilDepuisJeton(jeton).catch(() => null) : null;
  if (!profil || !profil.actif) {
    return NextResponse.json({ succes: false, erreur: "Reserve aux administrateurs." }, { status: 401 });
  }

  try {
    const { destinataire, sujet, contenu } = await request.json();
    if (typeof destinataire !== "string" || !/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(destinataire.trim())) {
      return NextResponse.json({ succes: false, erreur: "Adresse email invalide." }, { status: 400 });
    }
    if (typeof sujet !== "string" || !sujet.trim() || typeof contenu !== "string" || !contenu.trim()) {
      return NextResponse.json({ succes: false, erreur: "Sujet et contenu obligatoires." }, { status: 400 });
    }

    await resend.emails.send({
      from: "Horizon 360 <contact@hrz360.com>",
      to: destinataire.trim(),
      subject: sujet.slice(0, 200),
      html: contenu.slice(0, 50000),
    });

    return NextResponse.json({ succes: true });
  } catch (error) {
    return NextResponse.json({ succes: false, erreur: String(error) }, { status: 500 });
  }
}
