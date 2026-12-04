// Videos YouTube et Vimeo d'une visite 360 : rien n'est stocke chez nous, l'image d'apercu et
// la video viennent directement de YouTube / Vimeo.
export interface VideoEnLigne {
  fournisseur: "youtube" | "vimeo";
  id: string;
}

export function lireLienVideo(lien: string): VideoEnLigne | null {
  let url: URL;
  try {
    url = new URL(lien.trim().startsWith("http") ? lien.trim() : "https://" + lien.trim());
  } catch {
    return null;
  }
  const hote = url.hostname.replace(/^www\.|^m\./, "");
  let id: string | null | undefined = null;
  if (hote === "youtu.be") id = url.pathname.slice(1).split("/")[0];
  else if (hote === "youtube.com" || hote === "youtube-nocookie.com" || hote === "music.youtube.com") {
    id = url.searchParams.get("v") || url.pathname.match(/^\/(?:embed|shorts|live|v)\/([^/?#]+)/)?.[1];
  }
  if (id && /^[A-Za-z0-9_-]{11}$/.test(id)) return { fournisseur: "youtube", id };
  if (hote === "vimeo.com" || hote === "player.vimeo.com") {
    const vimeo = url.pathname.match(/(?:^|\/)(\d{5,12})(?:\/|$)/)?.[1];
    if (vimeo) return { fournisseur: "vimeo", id: vimeo };
  }
  return null;
}

export function videosDepuisLiens(liens: string[] | undefined): VideoEnLigne[] {
  return (liens || []).map(lireLienVideo).filter((v): v is VideoEnLigne => v !== null);
}

// Image d'apercu servie par YouTube (autorisee en 3D). Vimeo : image neutre avec un bouton lecture.
export function vignette(video: VideoEnLigne | undefined): string {
  if (video?.fournisseur === "youtube") return "https://i.ytimg.com/vi/" + video.id + "/hqdefault.jpg";
  return VIGNETTE_NEUTRE;
}

export const VIGNETTE_NEUTRE =
  "data:image/svg+xml;charset=utf-8," +
  encodeURIComponent(
    "<svg xmlns='http://www.w3.org/2000/svg' width='640' height='360'><defs><linearGradient id='f' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='#1e293b'/><stop offset='1' stop-color='#0f172a'/></linearGradient></defs><rect width='640' height='360' fill='url(#f)'/><circle cx='320' cy='180' r='54' fill='rgba(255,255,255,0.9)'/><path d='M302 150 L352 180 L302 210 Z' fill='#0f172a'/></svg>"
  );

// Lecteur integre (lecture automatique au clic du visiteur).
export function adresseLecteur(video: VideoEnLigne): string {
  if (video.fournisseur === "youtube") return "https://www.youtube-nocookie.com/embed/" + video.id + "?autoplay=1&rel=0&playsinline=1";
  return "https://player.vimeo.com/video/" + video.id + "?autoplay=1";
}
