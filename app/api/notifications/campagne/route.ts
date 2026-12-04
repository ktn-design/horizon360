import { NextResponse } from "next/server";
import { clientServiceRole, exigerPrincipal } from "@/lib/adminServeur";
import { envoyerNotifications, pushConfigure } from "@/lib/notificationsServeur";

// Admin > Notifications (administrateur principal) : statistiques des abonnes et envoi
// d'un message a tous, ou seulement a ceux interesses par certains types de biens / villes.

interface AbonneComplet {
  endpoint: string;
  p256dh: string;
  auth: string;
  langue: "fr" | "en";
  types: string[];
  villes: string[];
  est_admin: boolean;
  user_id: string | null;
}

async function tousLesAbonnes(): Promise<AbonneComplet[]> {
  const { data, error } = await clientServiceRole()
    .from("push_abonnements")
    .select("endpoint, p256dh, auth, langue, types, villes, est_admin, user_id");
  if (error) throw new Error(error.message);
  return (data || []) as AbonneComplet[];
}

function filtrer(abonnes: AbonneComplet[], types: string[], villes: string[], testAdmin: boolean) {
  if (testAdmin) return abonnes.filter((a) => a.est_admin);
  return abonnes.filter((a) => {
    const okType = types.length === 0 || types.some((t) => a.types?.includes(t));
    // Abonne sans ville choisie = interesse par toutes les villes.
    const okVille = villes.length === 0 || !a.villes?.length || villes.some((v) => a.villes.some((av) => av.includes(v) || v.includes(av)));
    return okType && okVille;
  });
}

function liste(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").map((x) => x.trim().toLowerCase()).filter(Boolean).slice(0, 20) : [];
}

export async function GET(request: Request) {
  const acces = await exigerPrincipal(request);
  if ("reponse" in acces) return acces.reponse;
  try {
    const abonnes = await tousLesAbonnes();
    const villes = new Map<string, number>();
    for (const a of abonnes) for (const v of a.villes || []) villes.set(v, (villes.get(v) || 0) + 1);
    return NextResponse.json({
      configure: pushConfigure(),
      total: abonnes.length,
      comptes: abonnes.filter((a) => a.user_id).length,
      admins: abonnes.filter((a) => a.est_admin).length,
      parType: {
        maison: abonnes.filter((a) => a.types?.includes("maison")).length,
        salle: abonnes.filter((a) => a.types?.includes("salle")).length,
        hotel: abonnes.filter((a) => a.types?.includes("hotel")).length,
      },
      villes: [...villes.entries()].sort((a, b) => b[1] - a[1]).slice(0, 15),
    });
  } catch (e) {
    return NextResponse.json({ erreur: String(e) }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const acces = await exigerPrincipal(request);
  if ("reponse" in acces) return acces.reponse;
  if (!pushConfigure()) return NextResponse.json({ erreur: "Cles VAPID absentes sur l'hebergeur." }, { status: 500 });
  try {
    const corps = await request.json();
    const titre = String(corps.titre || "").trim().slice(0, 80);
    const message = String(corps.message || "").trim().slice(0, 300);
    const url = String(corps.url || "/").trim().slice(0, 500) || "/";
    const image = typeof corps.image === "string" && /^https:\/\//.test(corps.image) ? corps.image.slice(0, 1000) : undefined;
    if (!titre || !message) return NextResponse.json({ erreur: "Titre et message obligatoires." }, { status: 400 });
    if (!/^(\/|https:\/\/)/.test(url)) return NextResponse.json({ erreur: "Lien invalide : commencez par / ou https://" }, { status: 400 });

    const cibles = filtrer(await tousLesAbonnes(), liste(corps.types), liste(corps.villes), corps.testAdmin === true);
    // Texte en anglais facultatif : sinon le texte francais pour tout le monde.
    const titreEn = String(corps.titreEn || "").trim().slice(0, 80);
    const messageEn = String(corps.messageEn || "").trim().slice(0, 300);
    const envoyes = await envoyerNotifications(clientServiceRole(), cibles, (l) => ({
      titre: l === "en" && titreEn ? titreEn : titre,
      corps: l === "en" && messageEn ? messageEn : message,
      url,
      image,
      etiquette: "campagne-" + Date.now(),
    }));
    return NextResponse.json({ cibles: cibles.length, envoyes });
  } catch (e) {
    return NextResponse.json({ erreur: String(e) }, { status: 500 });
  }
}
