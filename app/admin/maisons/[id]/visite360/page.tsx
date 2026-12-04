"use client";

import { use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { getMaisonParId, sauvegarderMaison } from "@/lib/store";
import EditeurVisite360 from "@/components/EditeurVisite360";
import { Maison, Panorama360 } from "@/types";

export default function Visite360MaisonPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const [maison, setMaison] = useState<Maison | null>(null);
  const [panoramas, setPanoramas] = useState<Panorama360[]>([]);
  const [charge, setCharge] = useState(false);

  useEffect(() => {
    async function charger() {
      const m = await getMaisonParId(id);
      if (m) {
        setMaison(m);
        setPanoramas(m.panoramas || []);
      }
      setCharge(true);
    }
    charger();
  }, [id, router]);

  async function sauvegarder(nouvellesPanoramas: Panorama360[]) {
    setPanoramas(nouvellesPanoramas);
    if (!maison) return;
    const maisonMaj: Maison = {
      ...maison,
      panoramas: nouvellesPanoramas,
      visiteVirtuelle: nouvellesPanoramas.length > 0,
    };
    await sauvegarderMaison(maisonMaj);
    setMaison(maisonMaj);
  }

  if (!charge) return null;
  if (!maison) return <p className="p-10">Maison introuvable.</p>;

  return (
    <main className="min-h-screen bg-slate-900 px-4 py-10 text-white">
      <Link href="/admin/dashboard" className="mb-6 inline-block text-slate-400 hover:text-white">
        Retour au tableau de bord
      </Link>

      <h1 className="mb-2 text-3xl font-bold">Visite 360 : {maison.titre}</h1>
      <p className="mb-8 text-slate-400">
        Ajoutez une photo 360 par pièce (ou par point de vue), puis choisissez un outil (pièce, avancer, fiche objet, lien, hologramme, vidéo, mesure) et cliquez directement dans la vue 360 : le repère est posé exactement à cet endroit.
      </p>

      <EditeurVisite360 panoramas={panoramas} onChange={sauvegarder} />
    </main>
  );
}