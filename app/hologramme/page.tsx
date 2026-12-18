import type { Metadata } from "next";
import HologrammeClient from "./HologrammeClient";

export const metadata: Metadata = { title: "Hologramme · Horizon 360", robots: { index: false } };

// Maquette 3D en realite augmentee, ouverte dans Chrome depuis l'application Android
// (la fenetre de l'application ne donne pas acces a la camera pour la realite augmentee).
export default async function Page({ searchParams }: { searchParams: Promise<{ src?: string; titre?: string }> }) {
  const { src = "", titre = "" } = await searchParams;
  // Seulement les maquettes stockees sur le site (pas n'importe quel fichier du web).
  const base = (process.env.NEXT_PUBLIC_SUPABASE_URL || "") + "/storage/v1/object/public/";
  const valide = !!process.env.NEXT_PUBLIC_SUPABASE_URL && src.startsWith(base) && /\.(glb|gltf)(\?|$)/i.test(src);
  return <HologrammeClient src={valide ? src : ""} titre={titre.slice(0, 120)} />;
}
