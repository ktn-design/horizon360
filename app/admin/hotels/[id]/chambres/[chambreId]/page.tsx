"use client";

import { useProfilAdmin } from "@/components/GardeAdmin";

import { supprimerOuDemander } from "@/lib/controle";

import { use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { getChambreParId, sauvegarderChambre, supprimerChambre, ChambreHotel, TypeLit } from "@/lib/store";
import { uploaderPhoto } from "@/lib/imageUtils";
import { texteErreur } from "@/lib/erreurs";
import EditeurExtras from "@/components/EditeurExtras";
import { Extra } from "@/types";

export default function ModifierChambrePage({ params }: { params: Promise<{ id: string; chambreId: string }> }) {
  const profilAdmin = useProfilAdmin();
  const { id: hotelId, chambreId } = use(params);
  const router = useRouter();
  const [charge, setCharge] = useState(false);
  const [photos, setPhotos] = useState<string[]>([]);
  const [enCours, setEnCours] = useState(false);
  const [extras, setExtras] = useState<Extra[]>([]);
  const [erreur, setErreur] = useState("");
  const [enregistrement, setEnregistrement] = useState(false);
  const [chambreExistante, setChambreExistante] = useState<ChambreHotel | null>(null);

  const [form, setForm] = useState({
    nom: "",
    description: "",
    prixParNuit: 0,
    capacite: 2,
    statut: "disponible" as ChambreHotel["statut"],
    visiteVirtuelle: false,
    typeLit: "" as TypeLit,
    estSuite: false,
    sallesDeBain: 1,
    climatisation: false,
  });

  useEffect(() => {
    async function charger() {
      const c = await getChambreParId(chambreId);
      if (c) {
        setChambreExistante(c);
        setForm({
          nom: c.nom,
          description: c.description,
          prixParNuit: c.prixParNuit,
          capacite: c.capacite,
          statut: c.statut,
          visiteVirtuelle: c.visiteVirtuelle,
          typeLit: c.typeLit || "",
          estSuite: c.estSuite || false,
          sallesDeBain: c.sallesDeBain || 1,
          climatisation: c.climatisation || false,
        });
        setPhotos(c.photos || []);
        setExtras(c.extras || []);
      }
      setCharge(true);
    }
    charger();
  }, [chambreId, router]);

  function champ(nom: string, valeur: any) {
    setForm((prev) => ({ ...prev, [nom]: valeur }));
  }

  async function handlePhotos(e: React.ChangeEvent<HTMLInputElement>) {
    const fichiers = e.target.files;
    if (!fichiers) return;
    setEnCours(true);
    setErreur("");
    const nouvelles: string[] = [];
    const echecs: string[] = [];
    for (let i = 0; i < fichiers.length; i++) {
      try {
        const url = await uploaderPhoto(fichiers[i]);
        nouvelles.push(url);
      } catch (err) {
        echecs.push(texteErreur(err));
      }
    }
    setPhotos((prev) => [...prev, ...nouvelles]);
    if (echecs.length > 0) setErreur(echecs.join("\n"));
    setEnCours(false);
    e.target.value = "";
  }

  function supprimerPhotoLocale(index: number) {
    setPhotos((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErreur("");

    const probleme = verifierFormulaire();
    if (probleme) {
      setErreur(probleme);
      return;
    }

    const chambreMaj: ChambreHotel = {
      id: chambreId,
      hotelId,
      nom: form.nom,
      description: form.description,
      prixParNuit: Number(form.prixParNuit),
      capacite: Number(form.capacite),
      statut: form.statut,
      photos,
      visiteVirtuelle: form.visiteVirtuelle,
      typeLit: form.typeLit,
      estSuite: form.estSuite,
      sallesDeBain: Number(form.sallesDeBain),
      climatisation: form.climatisation,
      panorama360Url: chambreExistante?.panorama360Url,
      panoramas: chambreExistante?.panoramas,
      extras: extras.map((x) => ({ ...x, nom: x.nom.trim(), prix: Number(x.prix) || 0 })).filter((x) => x.nom !== ""),
    };

    setEnregistrement(true);
    try {
      await sauvegarderChambre(chambreMaj);
      router.push("/admin/hotels/" + hotelId + "/chambres");
    } catch (err) {
      setErreur(texteErreur(err));
      setEnregistrement(false);
    }
  }

  // Controles avant envoi, avec un message precis pour chaque probleme.
  function verifierFormulaire(): string {
    if (enCours) return "Patientez : les photos sont encore en cours d'envoi.";
    if (!form.nom.trim()) return "Indiquez le nom de la chambre.";
    if (!form.description.trim()) return "Indiquez une description.";
    if (!(Number(form.prixParNuit) > 0)) return "Le prix par nuit doit etre superieur a 0.";
    if (!(Number(form.capacite) >= 1)) return "La capacite doit etre d'au moins 1 personne.";
    if (!(Number(form.sallesDeBain) >= 0)) return "Le nombre de salles de bain ne peut pas etre negatif.";
    if (photos.length === 0) return "Ajoutez au moins une photo de la chambre.";
    const sansNom = extras.some((x) => x.prix > 0 && !x.nom.trim());
    if (sansNom) return "Une option a un prix mais pas de nom : donnez-lui un nom ou supprimez-la.";
    if (extras.some((x) => Number(x.prix) < 0)) return "Le prix d'une option ne peut pas etre negatif.";
    return "";
  }

  async function handleSupprimer() {
    const resultat = await supprimerOuDemander({
      estPrincipal: profilAdmin.role === "principal",
      type: "chambre",
      id: chambreId,
      nom: form.nom || "Chambre",
      parentId: hotelId,
      confirmation: "Supprimer cette chambre definitivement ?",
      supprimer: () => supprimerChambre(chambreId),
    });
    if (resultat === "supprime") router.push("/admin/hotels/" + hotelId + "/chambres");
  }

  if (!charge) return <main className="min-h-screen page-theme px-4 py-10">Chargement...</main>;

  return (
    <main className="min-h-screen page-theme px-4 py-10">
      <Link href={"/admin/hotels/" + hotelId + "/chambres"} className="mb-6 inline-block text-slate-500 hover:text-slate-900">
        Retour aux chambres
      </Link>

      <h1 className="mb-8 text-3xl font-bold">Modifier la chambre</h1>

      <form onSubmit={handleSubmit} className="max-w-2xl space-y-5">
        <div>
          <label className="label text-slate-600">Nom de la chambre</label>
          <input required value={form.nom} onChange={(e) => champ("nom", e.target.value)} className="input" />
        </div>

        <div>
          <label className="label text-slate-600">Description</label>
          <textarea required value={form.description} onChange={(e) => champ("description", e.target.value)} className="input min-h-24" />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="label text-slate-600">Prix par nuit</label>
            <input required type="number" value={form.prixParNuit} onChange={(e) => champ("prixParNuit", e.target.value)} className="input" />
          </div>
          <div>
            <label className="label text-slate-600">Capacite (personnes)</label>
            <input required type="number" value={form.capacite} onChange={(e) => champ("capacite", e.target.value)} className="input" />
          </div>
        </div>

        <div>
          <label className="label text-slate-600">Statut</label>
          <select value={form.statut} onChange={(e) => champ("statut", e.target.value)} className="input">
            <option value="disponible">Disponible</option>
            <option value="loue">Loue</option>
            <option value="indisponible">Indisponible</option>
          </select>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="label text-slate-600">Type de lit</label>
            <select value={form.typeLit} onChange={(e) => champ("typeLit", e.target.value)} className="input">
              <option value="">Non specifie</option>
              <option value="queen">Queen size</option>
              <option value="king">King size</option>
              <option value="jumeaux">Lits jumeaux</option>
            </select>
          </div>
          <div>
            <label className="label text-slate-600">Salles de bain</label>
            <input required type="number" min="0" value={form.sallesDeBain} onChange={(e) => champ("sallesDeBain", e.target.value)} className="input" />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <label className="flex items-center gap-2 rounded-lg bg-white shadow-sm ring-1 ring-slate-200 p-3 text-sm text-slate-900">
            <input type="checkbox" checked={form.estSuite} onChange={(e) => champ("estSuite", e.target.checked)} />
            Suite
          </label>
          <label className="flex items-center gap-2 rounded-lg bg-white shadow-sm ring-1 ring-slate-200 p-3 text-sm text-slate-900">
            <input type="checkbox" checked={form.climatisation} onChange={(e) => champ("climatisation", e.target.checked)} />
            Climatisation
          </label>
          <label className="flex items-center gap-2 rounded-lg bg-white shadow-sm ring-1 ring-slate-200 p-3 text-sm text-slate-900">
            <input type="checkbox" checked={form.visiteVirtuelle} onChange={(e) => champ("visiteVirtuelle", e.target.checked)} />
            Visite virtuelle disponible
          </label>
        </div>

        <div>
          <label className="mb-2 block text-sm text-slate-600">Photos <span className="text-slate-500">(vous pouvez en choisir plusieurs à la fois ; la première est la photo principale, les visiteurs voient toutes les photos dans la galerie)</span></label>
          <input type="file" accept="image/*" multiple onChange={handlePhotos} className="input" />
          {enCours && <p className="mt-2 text-sm text-blue-600">Envoi des photos en cours...</p>}
          {photos.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-3">
              {photos.map((photo, i) => (
                <div key={i} className="relative">
                  <img src={photo} alt="" className="h-24 w-24 rounded-lg object-cover" />
                  <button
                    type="button"
                    onClick={() => supprimerPhotoLocale(i)}
                    className="absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full bg-red-600 text-xs font-bold text-white"
                  >
                    X
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <EditeurExtras type="chambre" extras={extras} onChange={setExtras} />

        {erreur && (
          <p role="alert" className="whitespace-pre-line rounded-lg border border-red-500/60 bg-red-500/10 p-4 text-sm text-red-700">
            {erreur}
          </p>
        )}

        <div className="flex gap-4">
          <button
            type="submit"
            disabled={enCours || enregistrement}
            className="rounded-lg bg-blue-600 px-6 py-3 font-semibold hover:bg-blue-700 disabled:opacity-50 text-white"
          >
            Enregistrer les modifications
          </button>
          <button type="button" onClick={handleSupprimer} className="rounded-lg bg-red-600 px-6 py-3 font-semibold hover:bg-red-700 text-white">
            Supprimer
          </button>
        </div>
      </form>
    </main>
  );
}