"use client";

import { use, useEffect, useState } from "react";
import { notFound } from "next/navigation";
import VisiteVirtuelle from "@/components/VisiteVirtuelle";
import { getImmeubleParId } from "@/lib/store";
import { pieceDepuisAdresse } from "@/lib/partageVue";
import { EtapeChantier } from "@/types";
import { useLanguage } from "@/lib/LanguageContext";

// Visite 360 d'une etape du chantier d'un immeuble.
export default function VisiteChantierPage({ params }: { params: Promise<{ id: string; etapeId: string }> }) {
  const { id, etapeId } = use(params);
  const { t } = useLanguage();
  const [etape, setEtape] = useState<EtapeChantier | null>(null);
  const [charge, setCharge] = useState(false);
  const [panoramaActuel, setPanoramaActuel] = useState("");

  useEffect(() => {
    getImmeubleParId(id).then((im) => {
      const e = im?.chantier?.find((x) => x.id === etapeId) || null;
      setEtape(e);
      if (e && e.panoramas.length > 0) setPanoramaActuel(pieceDepuisAdresse(e.panoramas));
      setCharge(true);
    });
  }, [id, etapeId]);

  if (charge && (!etape || etape.panoramas.length === 0)) return notFound();
  if (!charge || !etape || !panoramaActuel) return <main className="flex h-screen items-center justify-center bg-black text-white">{t("chargement")}</main>;

  const hotspots = etape.panoramas.find((p) => p.url === panoramaActuel)?.hotspots || [];
  return (
    <main className="fixed inset-0 z-50 h-dvh w-full overflow-hidden bg-black">
      <VisiteVirtuelle adresseQuitter={"/immeubles/" + id} panoramaUrl={panoramaActuel} hotspots={hotspots} panoramas={etape.panoramas} onChangerPanorama={setPanoramaActuel} />
    </main>
  );
}
