import { NextResponse } from "next/server";
import { clientServiceRole } from "@/lib/adminServeur";
import { COOKIE_SESSION_ADMIN } from "@/lib/permissions";
import { limiterAppels } from "@/lib/limiteurAppels";

// Statistiques des visites 360 (voir lib/statsVisite.ts) : evenements anonymes, ecrits par le
// serveur seulement. Robots et administrateurs ne sont pas comptes.
const EVENEMENTS = new Set([
  "vue_piece", "clic_objet", "clic_hologramme", "clic_video", "clic_lien", "lecture_youtube",
  "affichage_pub", "clic_pub", "vr", "ensemble", "guide_question", "partage", "metre",
]);
const TYPES = new Set(["maison", "hotel", "salle", "chambre"]);
const ROBOTS = /bot|crawl|spider|slurp|preview|headless|lighthouse|pagespeed|inspection|facebookexternalhit|whatsapp|telegram|vercel|python|curl|wget|axios|node-fetch|go-http|java\//i;

function texte(valeur: unknown, max: number): string | null {
  return typeof valeur === "string" && valeur.trim() ? valeur.trim().slice(0, max) : null;
}

export async function POST(request: Request) {
  // Un visiteur normal n'envoie que quelques dizaines d'evenements par visite.
  const limite = limiterAppels(request, "evenement-visite", 300, 10 * 60 * 1000);
  if (limite) return limite;
  try {
    const userAgent = request.headers.get("user-agent") || "";
    if (!userAgent || ROBOTS.test(userAgent)) return NextResponse.json({ ignore: "robot" });
    if (request.headers.get("cookie")?.includes(COOKIE_SESSION_ADMIN + "=")) return NextResponse.json({ ignore: "administrateur" });

    const corps = await request.json();
    const liste = (Array.isArray(corps) ? corps : [corps]).slice(0, 20);
    const lignes = liste
      .filter((e) => e && TYPES.has(e.bienType) && EVENEMENTS.has(e.evenement) && texte(e.bienId, 100))
      .map((e) => ({
        bien_type: e.bienType,
        bien_id: texte(e.bienId, 100),
        evenement: e.evenement,
        piece: texte(e.piece, 100),
        repere: texte(e.repere, 100),
        libelle: texte(e.libelle, 120),
        annonceur: texte(e.annonceur, 80),
        visiteur: typeof e.visiteur === "string" && /^[a-z0-9-]{8,64}$/i.test(e.visiteur) ? e.visiteur : null,
        source: userAgent.includes("Horizon360App") ? "application" : "site",
      }));
    if (lignes.length === 0) return NextResponse.json({ erreur: "Evenement invalide." }, { status: 400 });
    const { error } = await clientServiceRole().from("evenements_visites").insert(lignes);
    if (error) return NextResponse.json({ erreur: error.message }, { status: 500 });
    return NextResponse.json({ succes: true });
  } catch {
    return NextResponse.json({ erreur: "Requete invalide." }, { status: 400 });
  }
}
