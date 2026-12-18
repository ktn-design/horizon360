// Page precedente du site (dans le meme onglet), notee par components/NavigationApp.tsx.
// Sert au bouton « Quitter la visite » : si l'on vient de la fiche, on revient en arriere
// (au lieu d'ajouter une page de plus, que le bouton Retour ramenerait dans la visite).
const CLE = "h360_page_precedente";
const CLE_ACTUELLE = "h360_page_actuelle";

export function noterPage(chemin: string) {
  try {
    const actuelle = sessionStorage.getItem(CLE_ACTUELLE);
    if (actuelle === chemin) return;
    if (actuelle) sessionStorage.setItem(CLE, actuelle);
    sessionStorage.setItem(CLE_ACTUELLE, chemin);
  } catch {}
}

export function pagePrecedente(): string | null {
  try {
    return sessionStorage.getItem(CLE);
  } catch {
    return null;
  }
}
