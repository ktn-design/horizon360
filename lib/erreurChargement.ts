// Apres une mise a jour du site, un onglet reste ouvert sur l'ancienne version demande des
// fichiers JavaScript qui n'existent plus : « ChunkLoadError ». Le remede est de recharger la
// page une fois (elle prend alors la nouvelle version). Garde-fou : 20 s entre deux essais.
export function estErreurChargement(erreur: unknown): boolean {
  const e = erreur as { name?: string; message?: string } | null;
  const texte = (e?.name || "") + " " + (e?.message || String(erreur || ""));
  return /ChunkLoadError|Loading (CSS )?chunk|Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Failed to load chunk/i.test(texte);
}

export function rechargerUneFois(): boolean {
  try {
    const dernier = Number(sessionStorage.getItem("h360-recharge-chunk")) || 0;
    if (Date.now() - dernier < 20000) return false;
    sessionStorage.setItem("h360-recharge-chunk", String(Date.now()));
  } catch {
    // sessionStorage indisponible : on recharge quand meme, une seule fois par erreur
  }
  window.location.reload();
  return true;
}
