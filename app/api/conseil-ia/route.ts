import { limiterAppels } from "@/lib/limiteurAppels";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  // 30 demandes par 10 minutes et par adresse IP (cout de l'IA).
  const limite = limiterAppels(request, "conseil-ia", 30, 10 * 60 * 1000);
  if (limite) return limite;
  try {
    const body = await request.json();
    const { question, contexte, langue } = body;
    const anglais = langue === "en";

    const prompt =
      "Tu es un conseiller en decoration et amenagement interieur pour une plateforme immobiliere. " +
      "Voici les informations sur la piece ou le bien concerne : " + contexte + ". " +
      "Question du visiteur : " + question + ". " +
      "Reponds de maniere concrete, chaleureuse et utile, " + (anglais ? "en anglais" : "en francais") + ", en 3-4 phrases maximum, sans mise en forme markdown.";

    const reponse = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent?key=" + process.env.GEMINI_API_KEY,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
        }),
      }
    );

    const data = await reponse.json();
    const texteReponse = data.candidates?.[0]?.content?.parts?.[0]?.text || (anglais ? "Sorry, I could not generate an answer." : "Désolé, je n'ai pas pu générer de réponse.");

    return NextResponse.json({ reponse: texteReponse });
  } catch (error) {
    return NextResponse.json({ reponse: "Une erreur est survenue. / Something went wrong.", erreur: String(error) }, { status: 500 });
  }
}