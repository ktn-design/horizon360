// Themes du site, choisis par l'administrateur principal (Admin > Parametres > Theme).
// Un theme change le fond des pages, la barre de menu, le pied de page et la couleur
// des boutons principaux. Les cartes et formulaires restent clairs et lisibles.
//
// Les couleurs elles-memes sont dans app/globals.css ([data-theme="..."]) : ici, seulement
// la liste, les noms et les pastilles d'apercu de l'admin. Pour ajouter un theme :
// une entree ici + un bloc [data-theme="..."] dans globals.css.

export interface Theme {
  id: string;
  nom: string;
  description: string;
  // Pastilles d'apercu dans l'admin : fond, barre de menu, bouton.
  apercu: { fond: string; nav: string; accent: string };
  // Animation sur tout l'ecran (jamais devant un clic).
  decoration?: "neige" | "confettis_rdc";
  // Petit embleme anime a cote du nom du site, dans la barre de menu.
  embleme?: "sapin" | "drapeau_rdc";
}

export const THEMES: Theme[] = [
  { id: "clair", nom: "Clair", description: "Fond blanc, sobre et lumineux (par défaut).", apercu: { fond: "#f8fafc", nav: "#ffffff", accent: "#2563eb" } },
  { id: "gris", nom: "Gris", description: "Gris doux, élégant et professionnel.", apercu: { fond: "#eef0f3", nav: "#374151", accent: "#334155" } },
  { id: "sombre", nom: "Sombre", description: "Fond noir bleuté, comme l'ancien site.", apercu: { fond: "#0f172a", nav: "#020617", accent: "#2563eb" } },
  { id: "bleu_nuit", nom: "Bleu nuit", description: "Bleu foncé, chic pour le soir.", apercu: { fond: "#0b1e3f", nav: "#081631", accent: "#3b82f6" } },
  { id: "bleu_ciel", nom: "Bleu ciel", description: "Bleu clair et frais.", apercu: { fond: "#e0f2fe", nav: "#0284c7", accent: "#0284c7" } },
  { id: "rouge", nom: "Rouge", description: "Rouge bordeaux, pour les grandes occasions.", apercu: { fond: "#fff5f5", nav: "#9f1239", accent: "#be123c" } },
  { id: "noel", nom: "Noël", description: "Nuit vert sapin, neige qui tombe et petit sapin animé.", apercu: { fond: "#0f3d24", nav: "#14532d", accent: "#dc2626" }, decoration: "neige", embleme: "sapin" },
  { id: "independance_rdc", nom: "Indépendance RDC", description: "Bleu ciel, rouge et jaune (30 juin), drapeau et confettis.", apercu: { fond: "#eef7ff", nav: "#007fff", accent: "#ce1021" }, decoration: "confettis_rdc", embleme: "drapeau_rdc" },
  { id: "fete", nom: "Fête / Or", description: "Doré, pour le Nouvel An et les événements.", apercu: { fond: "#fffbeb", nav: "#78350f", accent: "#d97706" } },
];

export const THEME_PAR_DEFAUT = "clair";

export function themeValide(id: string | null | undefined): string {
  return THEMES.some((t) => t.id === id) ? (id as string) : THEME_PAR_DEFAUT;
}

export function themeParId(id: string | null | undefined): Theme {
  return THEMES.find((t) => t.id === id) || THEMES[0];
}
