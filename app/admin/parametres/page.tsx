"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getParametres, sauvegarderParametres } from "@/lib/store";
import { uploaderPhoto } from "@/lib/imageUtils";
import { ParametresSite } from "@/types";
import { texteErreur } from "@/lib/erreurs";
import ChoixTheme from "@/components/ChoixTheme";
import InterrupteurHotels from "@/components/InterrupteurHotels";
import EditeurFondsPages from "@/components/EditeurFondsPages";
import { tousLesFonds } from "@/lib/fondsPages";

export default function ParametresPage() {
  const router = useRouter();
  const [charge, setCharge] = useState(false);
  const [enregistre, setEnregistre] = useState(false);
  const [enCours, setEnCours] = useState(false);
  const [form, setForm] = useState<ParametresSite>({
    nomSite: "",
    description: "",
    email: "",
    telephone: "",
    whatsapp: "",
    adresse: "",
    texteAPropos: "",
    imageAccueilUrl: "",
    imagesDiaporama: [],
    imageMaisonsUrl: "",
    imagesDiaporamaMaisons: [],
    imageHotelsUrl: "",
    imagesDiaporamaHotels: [],
    imageSallesUrl: "",
    imagesDiaporamaSalles: [],
    couleurBoutonMaisons: "#2563eb",
    couleurBoutonHotels: "#2563eb",
    couleurBoutonSalles: "#2563eb",
  });

  useEffect(() => {
    async function verifierEtCharger() {
      const p = await getParametres();
      setForm({ ...p, fondsPages: tousLesFonds(p) });
      setCharge(true);
    }
    verifierEtCharger();
  }, [router]);

  function champ(nom: string, valeur: string) {
    setForm((prev) => ({ ...prev, [nom]: valeur }));
    setEnregistre(false);
  }

  async function handleImage(nomChamp: string, e: React.ChangeEvent<HTMLInputElement>) {
    const fichier = e.target.files?.[0];
    if (!fichier) return;
    setEnCours(true);
    try {
      const url = await uploaderPhoto(fichier);
      champ(nomChamp, url);
    } catch (err) {
      alert(texteErreur(err));
    }
    setEnCours(false);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    try {
      await sauvegarderParametres(form);
      setEnregistre(true);
    } catch (err) {
      alert(texteErreur(err));
    }
  }

  if (!charge) return <main className="min-h-screen page-theme px-4 py-10">Chargement...</main>;

  return (
    <main className="min-h-screen page-theme px-4 py-10">
      <h1 className="mb-8 text-3xl font-bold">Parametres du site</h1>

      <div className="mb-10">
        <ChoixTheme />
        <div className="mt-6">
          <InterrupteurHotels />
        </div>
      </div>

      {enCours && <p className="mb-4 text-blue-600">Envoi de l'image en cours...</p>}

      <form onSubmit={handleSubmit} className="max-w-2xl space-y-8">
        <div className="space-y-5">
          <h2 className="text-xl font-semibold text-blue-600">Informations generales (affichees dans le pied de page)</h2>

          <div>
            <label className="label text-slate-600">Nom du site</label>
            <input value={form.nomSite} onChange={(e) => champ("nomSite", e.target.value)} className="input" />
          </div>

          <div>
            <label className="label text-slate-600">Slogan / description courte</label>
            <input value={form.description} onChange={(e) => champ("description", e.target.value)} className="input" />
          </div>

          <div>
            <label className="label text-slate-600">Texte "A propos"</label>
            <textarea value={form.texteAPropos} onChange={(e) => champ("texteAPropos", e.target.value)} className="input min-h-32" />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="label text-slate-600">Email de contact</label>
              <input value={form.email} onChange={(e) => champ("email", e.target.value)} className="input" />
            </div>
            <div>
              <label className="label text-slate-600">Telephone</label>
              <input value={form.telephone} onChange={(e) => champ("telephone", e.target.value)} className="input" />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="label text-slate-600">WhatsApp (sans +)</label>
              <input value={form.whatsapp} onChange={(e) => champ("whatsapp", e.target.value)} className="input" />
            </div>
            <div>
              <label className="label text-slate-600">Adresse</label>
              <input value={form.adresse} onChange={(e) => champ("adresse", e.target.value)} className="input" />
            </div>
          </div>
        </div>

        <div className="border-t border-slate-200 pt-6">
          <EditeurFondsPages
            valeur={form.fondsPages || {}}
            onChange={(v) => {
              setForm((prev) => ({ ...prev, fondsPages: v }));
              setEnregistre(false);
            }}
          />
        </div>

        <div className="space-y-5 border-t border-slate-200 pt-6">
          <h2 className="text-xl font-semibold text-blue-600">Bouton / carte "Maisons"</h2>
          <div>
            <label className="mb-2 block text-sm text-slate-600">Image du bouton Maisons</label>
            <input type="file" accept="image/*" onChange={(e) => handleImage("imageMaisonsUrl", e)} className="input" />
            {form.imageMaisonsUrl && <img src={form.imageMaisonsUrl} alt="" className="mt-3 h-32 w-full rounded-lg object-cover" />}
          </div>
          <div>
            <label className="label text-slate-600">Couleur du bouton Maisons</label>
            <input type="color" value={form.couleurBoutonMaisons} onChange={(e) => champ("couleurBoutonMaisons", e.target.value)} className="h-12 w-24 rounded-lg" />
          </div>
        </div>

        <div className="space-y-5 border-t border-slate-200 pt-6">
          <h2 className="text-xl font-semibold text-blue-600">Bouton / carte "Hotels"</h2>
          <div>
            <label className="mb-2 block text-sm text-slate-600">Image du bouton Hotels</label>
            <input type="file" accept="image/*" onChange={(e) => handleImage("imageHotelsUrl", e)} className="input" />
            {form.imageHotelsUrl && <img src={form.imageHotelsUrl} alt="" className="mt-3 h-32 w-full rounded-lg object-cover" />}
          </div>
          <div>
            <label className="label text-slate-600">Couleur du bouton Hotels</label>
            <input type="color" value={form.couleurBoutonHotels} onChange={(e) => champ("couleurBoutonHotels", e.target.value)} className="h-12 w-24 rounded-lg" />
          </div>
        </div>

        <div className="space-y-5 border-t border-slate-200 pt-6">
          <h2 className="text-xl font-semibold text-blue-600">Bouton / carte "Salles"</h2>
          <div>
            <label className="mb-2 block text-sm text-slate-600">Image du bouton Salles</label>
            <input type="file" accept="image/*" onChange={(e) => handleImage("imageSallesUrl", e)} className="input" />
            {form.imageSallesUrl && <img src={form.imageSallesUrl} alt="" className="mt-3 h-32 w-full rounded-lg object-cover" />}
          </div>
          <div>
            <label className="label text-slate-600">Couleur du bouton Salles</label>
            <input type="color" value={form.couleurBoutonSalles} onChange={(e) => champ("couleurBoutonSalles", e.target.value)} className="h-12 w-24 rounded-lg" />
          </div>
        </div>

        <button type="submit" className="rounded-lg bg-blue-600 px-6 py-3 font-semibold hover:bg-blue-700 text-white">
          Enregistrer les parametres
        </button>

        {enregistre && <p className="text-emerald-600">Parametres enregistres avec succes.</p>}
      </form>
    </main>
  );
}