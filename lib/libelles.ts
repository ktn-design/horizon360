// Libelles des valeurs enregistrees dans la base (statut, pays...), dans la langue du visiteur.
import type { CleTraduction } from "./translations";

// Les pays sont enregistres en francais (valeur stockee dans la base) ; en anglais, on
// affiche leur nom anglais, retrouve grace aux noms officiels du navigateur (Intl).
let nomsAnglais: Map<string, string> | null = null;
// Noms ecrits differemment de ceux du navigateur.
const AUTRES_NOMS: Record<string, string> = {
  Birmanie: "Myanmar (Burma)",
  Kirghizistan: "Kyrgyzstan",
  Marshall: "Marshall Islands",
  Palestine: "Palestine",
  "Republique Tcheque": "Czechia",
  "Saint-Kitts-et-Nevis": "St. Kitts & Nevis",
  Salomon: "Solomon Islands",
  Vatican: "Vatican City",
};
function sansAccents(texte: string) {
  return texte
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z]/g, "");
}
function nomAnglais(pays: string): string {
  if (!nomsAnglais) {
    nomsAnglais = new Map();
    try {
      const fr = new Intl.DisplayNames(["fr"], { type: "region" });
      const en = new Intl.DisplayNames(["en"], { type: "region" });
      const lettres = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
      for (const a of lettres)
        for (const b of lettres) {
          const code = a + b;
          const nomFr = fr.of(code);
          if (nomFr && nomFr !== code) nomsAnglais.set(sansAccents(nomFr), en.of(code) || nomFr);
        }
    } catch {
      // navigateur ancien : noms francais
    }
  }
  const cle = sansAccents(pays.replace(/\s*\(.*\)$/, ""));
  return nomsAnglais.get(cle) || AUTRES_NOMS[pays] || pays;
}

// Nom d'un pays (enregistre en francais) dans la langue du visiteur.
export function nomPays(pays: string, langue: string): string {
  return langue === "en" && pays ? nomAnglais(pays) : pays;
}

// Statut d'un bien : disponible, loue, vendu, indisponible.
export function libelleStatut(statut: string | undefined, t: (cle: CleTraduction) => string): string {
  if (!statut) return "";
  const cle = ("statut_" + statut) as CleTraduction;
  const texte = t(cle);
  return texte && texte !== cle ? texte : statut;
}
