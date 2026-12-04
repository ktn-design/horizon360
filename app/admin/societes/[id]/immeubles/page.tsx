"use client";

import { useProfilAdmin } from "@/components/GardeAdmin";

import { supprimerOuDemander } from "@/lib/controle";

import { use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { getSocieteParId, getImmeublesParSociete, sauvegarderImmeuble, supprimerImmeuble } from "@/lib/store";
import { uploaderPhoto } from "@/lib/imageUtils";
import SelectPays from "@/components/SelectPays";
import { Immeuble } from "@/types";
import { texteErreur } from "@/lib/erreurs";

export default function ImmeublesAdminPage({ params }: { params: Promise<{ id: string }> }) {
  const profilAdmin = useProfilAdmin();
  const { id: societeId } = use(params);
  const router = useRouter();
  const [pret, setPret] = useState(false);
  const [immeubles, setImmeubles] = useState<Immeuble[]>([]);
  const [nomSociete, setNomSociete] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const [enCours, setEnCours] = useState(false);

  const [form, setForm] = useState({
    nom: "",
    description: "",
    pays: "",
    province: "",
    ville: "",
    quartier: "",
  });

  useEffect(() => {
    async function charger() {
      const societe = await getSocieteParId(societeId);
      setNomSociete(societe ? societe.nom : "Societe");
      const im = await getImmeublesParSociete(societeId);
      setImmeubles(im);
      setPret(true);
    }
    charger();
  }, [router, societeId]);

  function champ(nom: string, valeur: string) {
    setForm((prev) => ({ ...prev, [nom]: valeur }));
  }

  async function handlePhotos(e: React.ChangeEvent<HTMLInputElement>) {
    const fichiers = e.target.files;
    if (!fichiers) return;
    setEnCours(true);
    const nouvelles: string[] = [];
    for (let i = 0; i < fichiers.length; i++) {
      try {
        const url = await uploaderPhoto(fichiers[i]);
        nouvelles.push(url);
      } catch (err) {
        alert(texteErreur(err));
      }
    }
    setPhotos((prev) => [...prev, ...nouvelles]);
    setEnCours(false);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const nouvelImmeuble: Immeuble = {
      id: Date.now().toString(),
      societeId,
      nom: form.nom,
      description: form.description,
      localisation: {
        pays: form.pays,
        province: form.province,
        ville: form.ville,
        quartier: form.quartier || undefined,
      },
      photos,
    };
    await sauvegarderImmeuble(nouvelImmeuble);
    setImmeubles(await getImmeublesParSociete(societeId));
    setForm({ nom: "", description: "", pays: "", province: "", ville: "", quartier: "" });
    setPhotos([]);
  }

  async function handleSupprimer(id: string) {
    const resultat = await supprimerOuDemander({
      estPrincipal: profilAdmin.role === "principal",
      type: "immeuble",
      id,
      nom: immeubles.find((x) => x.id === id)?.nom || "Immeuble",
      parentId: societeId,
      confirmation: "Supprimer cet immeuble ?",
      supprimer: () => supprimerImmeuble(id),
    });
    if (resultat === "supprime") setImmeubles(await getImmeublesParSociete(societeId));
  }

  if (!pret) return <main className="min-h-screen page-theme px-4 py-10">Chargement...</main>;

  return (
    <main className="min-h-screen page-theme px-4 py-10">
      <Link href="/admin/societes" className="mb-6 inline-block text-slate-500 hover:text-slate-900">
        Retour aux societes
      </Link>

      <h1 className="mb-8 text-3xl font-bold">Immeubles de {nomSociete}</h1>

      <form onSubmit={handleSubmit} className="mb-10 max-w-xl space-y-4 rounded-xl bg-white shadow-sm ring-1 ring-slate-200 p-6 text-slate-900">
        <h2 className="text-xl font-semibold">Ajouter un immeuble</h2>

        <div>
          <label className="label text-slate-600">Nom de l'immeuble</label>
          <input required value={form.nom} onChange={(e) => champ("nom", e.target.value)} className="input" placeholder="Grace Tower" />
        </div>

        <div>
          <label className="label text-slate-600">Description</label>
          <textarea value={form.description} onChange={(e) => champ("description", e.target.value)} className="input min-h-20" />
        </div>

        <div className="grid grid-cols-3 gap-4">
          <div>
            <label className="label text-slate-600">Pays</label>
            <SelectPays value={form.pays} onChange={(v) => champ("pays", v)} className="input" />
          </div>
          <div>
            <label className="label text-slate-600">Province/Etat</label>
            <input required value={form.province} onChange={(e) => champ("province", e.target.value)} className="input" />
          </div>
          <div>
            <label className="label text-slate-600">Ville</label>
            <input required value={form.ville} onChange={(e) => champ("ville", e.target.value)} className="input" />
          </div>
        </div>

        <div>
          <label className="label text-slate-600">Quartier (optionnel)</label>
          <input value={form.quartier} onChange={(e) => champ("quartier", e.target.value)} className="input" />
        </div>

        <div>
          <label className="mb-2 block text-sm text-slate-600">Photos <span className="text-slate-500">(vous pouvez en choisir plusieurs à la fois ; la première est la photo principale, les visiteurs voient toutes les photos dans la galerie)</span></label>
          <input type="file" accept="image/*" multiple onChange={handlePhotos} className="input" />
          {enCours && <p className="mt-2 text-sm text-blue-600">Envoi en cours...</p>}
          {photos.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-3">
              {photos.map((photo, i) => (
                <img key={i} src={photo} alt="" className="h-20 w-20 rounded-lg object-cover" />
              ))}
            </div>
          )}
        </div>

        <button type="submit" className="rounded-lg bg-blue-600 px-6 py-3 font-semibold hover:bg-blue-700 text-white">
          Ajouter l'immeuble
        </button>
      </form>

      <h2 className="mb-4 text-xl font-semibold">Immeubles existants ({immeubles.length})</h2>
      <div className="space-y-4">
        {immeubles.map((immeuble) => (
          <div key={immeuble.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white shadow-sm ring-1 ring-slate-200 p-5 text-slate-900">
            <div>
              <p className="font-semibold">{immeuble.nom}</p>
              <p className="text-sm text-slate-500">{immeuble.localisation.ville}, {immeuble.localisation.province}</p>
            </div>
            <div className="flex gap-2">
              <Link
                href={"/admin/societes/" + societeId + "/immeubles/" + immeuble.id}
                className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold hover:bg-blue-700 text-white"
              >
                Modifier (photos, maquette 3D, reperes)
              </Link>
              <button onClick={() => handleSupprimer(immeuble.id)} className="rounded-lg bg-red-600 px-4 py-2 text-sm hover:bg-red-700 text-white">
                Supprimer
              </button>
            </div>
          </div>
        ))}
      </div>

      {immeubles.length === 0 && <p className="text-slate-500">Aucun immeuble ajoute pour l'instant.</p>}
    </main>
  );
}