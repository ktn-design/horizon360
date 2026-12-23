import { NextResponse } from "next/server";
import { limiterAppels } from "@/lib/limiteurAppels";

// Traduction automatique (francais -> anglais) des textes saisis par les administrateurs :
// titres et descriptions des biens, texte « A propos »... Le navigateur garde ensuite les
// traductions (components/Traduit.tsx) : chaque texte n'est traduit qu'une fois par visiteur.
const cache = new Map<string, string>();

export async function POST(request: Request) {
  const limite = limiterAppels(request, "traduire", 120, 10 * 60 * 1000);
  if (limite) return limite;
  try {
    const corps = (await request.json()) as { textes?: unknown };
    const textes = (Array.isArray(corps.textes) ? corps.textes : [])
      .filter((t): t is string => typeof t === "string")
      .slice(0, 40)
      .map((t) => t.slice(0, 4000));
    if (textes.length === 0) return NextResponse.json({ traductions: [] });

    const aTraduire = [...new Set(textes.filter((t) => !cache.has(t)))];
    if (aTraduire.length > 0) {
      const consigne =
        "Translate each French text of this JSON array into natural English for a real-estate website " +
        "(houses, apartments, event venues, hotels in Kinshasa, DR Congo, and elsewhere). " +
        "Keep proper names (people, streets, neighbourhoods, brands, building names), numbers, prices and currencies unchanged. " +
        "If a text is already in English or is only a proper name, return it unchanged. " +
        "Answer ONLY with a JSON array of strings, same length and same order.\n\n" +
        JSON.stringify(aTraduire);
      let resultat: string[] | null = null;
      for (const modele of ["gemini-flash-lite-latest", "gemini-flash-latest"]) {
        try {
          const reponse = await fetch(
            "https://generativelanguage.googleapis.com/v1beta/models/" + modele + ":generateContent?key=" + process.env.GEMINI_API_KEY,
            {
              method: "POST",
              signal: AbortSignal.timeout(15000),
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                contents: [{ parts: [{ text: consigne }] }],
                generationConfig: { temperature: 0.1, responseMimeType: "application/json" },
              }),
            }
          );
          const data = await reponse.json();
          const texte = data.candidates?.[0]?.content?.parts?.[0]?.text;
          const liste = texte ? JSON.parse(texte) : null;
          if (Array.isArray(liste) && liste.length === aTraduire.length && liste.every((x) => typeof x === "string")) {
            resultat = liste;
            break;
          }
        } catch {
          // modele suivant
        }
      }
      if (!resultat) return NextResponse.json({ erreur: "Traduction indisponible." }, { status: 502 });
      if (cache.size > 3000) cache.clear();
      aTraduire.forEach((t, i) => cache.set(t, resultat![i]));
    }
    return NextResponse.json({ traductions: textes.map((t) => cache.get(t) ?? t) });
  } catch {
    return NextResponse.json({ erreur: "Requete invalide." }, { status: 400 });
  }
}
