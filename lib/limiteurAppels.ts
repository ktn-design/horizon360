import { NextResponse } from "next/server";

// Limite simple du nombre d'appels par adresse IP (en memoire, par serveur) : protege les
// routes publiques couteuses (IA) contre les appels en boucle. Renvoie une reponse 429 a
// renvoyer telle quelle, ou null si l'appel est permis.
const compteurs = new Map<string, { debut: number; nombre: number }>();

export function limiterAppels(request: Request, nom: string, maximum: number, fenetreMs: number): NextResponse | null {
  const ip = (request.headers.get("x-forwarded-for") || "").split(",")[0].trim() || request.headers.get("x-real-ip") || "inconnue";
  const cle = nom + ":" + ip;
  const maintenant = Date.now();
  const c = compteurs.get(cle);
  if (!c || maintenant - c.debut > fenetreMs) {
    compteurs.set(cle, { debut: maintenant, nombre: 1 });
  } else if (++c.nombre > maximum) {
    return NextResponse.json({ erreur: "Trop de demandes. Patientez quelques minutes." }, { status: 429 });
  }
  // Menage de temps en temps.
  if (compteurs.size > 5000) {
    for (const [k, v] of compteurs) if (maintenant - v.debut > fenetreMs) compteurs.delete(k);
  }
  return null;
}
