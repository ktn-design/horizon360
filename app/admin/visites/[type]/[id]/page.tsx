"use client";

// « Faire visiter » : tout ce qui sert a montrer un bien a des clients (presentation de la maquette,
// visite groupee, visites 360 accompagnees), sans passer par le formulaire « Modifier ».
// L'administrateur principal peut faire visiter tous les biens ; un administrateur secondaire,
// seulement ceux des sections qu'il gere.
import { use, useEffect, useState } from "react";
import Link from "next/link";
import { useProfilAdmin } from "@/components/GardeAdmin";
import { peutGuiderIci, type SectionAdmin } from "@/lib/permissions";
import { getChambresParHotel, getHotelParId, getImmeubleParId, getMaisonParId, getSalleParId } from "@/lib/store";
import VisionneuseMaquette3D, { type VisiteDuGroupe } from "@/components/VisionneuseMaquette3D";

interface BienAVisiter {
  titre: string;
  fiche: string;
  maquette?: string;
  visites: VisiteDuGroupe[];
}

const SECTIONS: Record<string, SectionAdmin[]> = {
  maison: ["maisons"],
  hotel: ["hotels", "chambres"],
  salle: ["salles"],
};

async function chargerBien(type: string, id: string): Promise<BienAVisiter | null> {
  if (type === "maison") {
    const m = await getMaisonParId(id);
    if (!m) return null;
    // Appartement : la maquette est celle de l'immeuble.
    const immeuble = m.immeubleId ? await getImmeubleParId(m.immeubleId) : undefined;
    return {
      titre: m.titre,
      fiche: "/maisons/" + m.id,
      maquette: m.maquette3dUrl || immeuble?.maquette3dUrl,
      visites: m.visiteVirtuelle ? [{ nom: m.titre, adresse: "/maisons/" + m.id + "/visite" }] : [],
    };
  }
  if (type === "salle") {
    const s = await getSalleParId(id);
    if (!s) return null;
    return {
      titre: s.titre,
      fiche: "/salles/" + s.id,
      maquette: s.maquette3dUrl,
      visites: s.visiteVirtuelle ? [{ nom: s.titre, adresse: "/salles/" + s.id + "/visite" }] : [],
    };
  }
  if (type === "hotel") {
    const [h, chambres] = await Promise.all([getHotelParId(id), getChambresParHotel(id)]);
    if (!h) return null;
    const visites: VisiteDuGroupe[] = h.visiteVirtuelle ? [{ nom: h.titre, adresse: "/hotels/" + h.id + "/visite" }] : [];
    for (const c of chambres) {
      if (c.visiteVirtuelle) visites.push({ nom: "Chambre : " + c.nom, adresse: "/hotels/" + h.id + "/chambres/" + c.id + "/visite" });
    }
    return { titre: h.titre, fiche: "/hotels/" + h.id, visites };
  }
  return null;
}

export default function FaireVisiterPage({ params }: { params: Promise<{ type: string; id: string }> }) {
  const { type, id } = use(params);
  const profil = useProfilAdmin();
  const sections = SECTIONS[type] || [];
  const autorise = peutGuiderIci(profil, sections);
  const [bien, setBien] = useState<BienAVisiter | null | undefined>(undefined);

  useEffect(() => {
    if (!autorise) return;
    let actif = true;
    chargerBien(type, id)
      .then((b) => actif && setBien(b))
      .catch(() => actif && setBien(null));
    return () => {
      actif = false;
    };
  }, [type, id, autorise]);

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 text-slate-900">
      <Link href="/admin/dashboard" className="text-sm font-semibold text-sky-700 hover:underline">
        ← Tableau de bord
      </Link>

      {!autorise ? (
        <p className="mt-6 rounded-xl bg-amber-50 p-4 text-amber-900 ring-1 ring-amber-200">
          Ce bien appartient à une section qui ne vous est pas attribuée : seul l&apos;administrateur principal ou le gestionnaire de cette section peut le faire visiter.
        </p>
      ) : bien === undefined ? (
        <p className="mt-6 text-slate-600">Chargement…</p>
      ) : bien === null ? (
        <p className="mt-6 text-slate-600">Bien introuvable.</p>
      ) : (
        <>
          <h1 className="mt-4 text-2xl font-bold">🎥 Faire visiter : {bien.titre}</h1>
          <p className="mt-1 text-sm text-slate-600">
            Ici, rien ne se modifie : vous montrez seulement le bien. Pour changer ses informations, utilisez « Modifier » dans le tableau de bord.
          </p>

          <section className="mt-8 rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
            <h2 className="text-lg font-semibold">Maquette 3D</h2>
            {bien.maquette ? (
              <>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-700">
                  <li><strong>Présenter à un client</strong> : donnez-lui le code à 4 chiffres ; dans son casque, la maquette suit vos gestes.</li>
                  <li><strong>Visite groupée</strong> : créez un groupe, partagez le code ou le lien (WhatsApp), choisissez qui peut parler, puis emmenez le groupe dans la visite 360.</li>
                  <li><strong>Flèche</strong> : pendant une présentation ou une visite groupée, cliquez sur la maquette pour montrer un endroit.</li>
                </ul>
                <div className="mt-4">
                  <VisionneuseMaquette3D url={bien.maquette} titre={bien.titre} ouverteDirectement sectionsGuide={sections} visitesDuGroupe={bien.visites} />
                </div>
              </>
            ) : (
              <p className="mt-2 text-sm text-slate-600">Ce bien n&apos;a pas de maquette 3D.</p>
            )}
          </section>

          <section className="mt-6 rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
            <h2 className="text-lg font-semibold">Visites 360 accompagnées</h2>
            {bien.visites.length > 0 ? (
              <>
                <p className="mt-2 text-sm text-slate-700">
                  Ouvrez la visite, puis touchez « Visite accompagnée » pour obtenir un code : les personnes qui l&apos;entrent voient exactement ce que vous montrez (téléphone, ordinateur ou casque).
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  {bien.visites.map((v) => (
                    <Link key={v.adresse} href={v.adresse} className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700">
                      Ouvrir la visite 360 · {v.nom}
                    </Link>
                  ))}
                </div>
              </>
            ) : (
              <p className="mt-2 text-sm text-slate-600">Aucune visite 360 n&apos;est encore publiée pour ce bien.</p>
            )}
          </section>

          <p className="mt-6 text-sm">
            <Link href={bien.fiche} className="font-semibold text-sky-700 hover:underline">
              Voir la fiche publique du bien
            </Link>
          </p>
        </>
      )}
    </main>
  );
}
