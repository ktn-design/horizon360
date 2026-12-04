// Lecture cote serveur (proxy.ts, routes API) de l'interrupteur « section Hotels »,
// directement aupres de Supabase, avec un petit cache en memoire de 20 s.
let cache: { valeur: boolean; jusqua: number } | null = null;

export async function hotelsVisiblesServeur(): Promise<boolean> {
  if (cache && cache.jusqua > Date.now()) return cache.valeur;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const cle = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  let valeur = false;
  if (url && cle) {
    try {
      const reponse = await fetch(url + "/rest/v1/parametres_site?select=*&id=eq.1", {
        headers: { apikey: cle, Authorization: "Bearer " + cle },
        cache: "no-store",
      });
      if (reponse.ok) {
        const lignes = await reponse.json();
        valeur = Array.isArray(lignes) && lignes[0]?.hotels_visibles === true;
      }
    } catch {
      valeur = cache?.valeur ?? false;
    }
  }
  cache = { valeur, jusqua: Date.now() + 20_000 };
  return valeur;
}
