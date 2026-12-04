import { enTetesAdmin } from "./sessionAdmin";

// Administration uniquement : la route /api/envoyer-email exige la session d'un administrateur.
export async function envoyerEmail(destinataire: string, sujet: string, contenu: string) {
  try {
    await fetch("/api/envoyer-email", {
      method: "POST",
      headers: await enTetesAdmin(),
      body: JSON.stringify({ destinataire, sujet, contenu }),
    });
  } catch (err) {
    console.error("Erreur envoi email:", err);
  }
}
