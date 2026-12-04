"use client";

import { useProfilAdmin } from "@/components/GardeAdmin";

import { supprimerOuDemander } from "@/lib/controle";

import { use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getMaisonParId, getImmeubles, sauvegarderMaison, supprimerMaison } from "@/lib/store";
import { uploaderPhoto } from "@/lib/imageUtils";
import { Maison } from "@/types";
import { texteErreur } from "@/lib/erreurs";
import EditeurMaquette3D from "@/components/EditeurMaquette3D";
import { EditeurEquipements } from "@/components/Equipements";
import ChoixPositionCarte from "@/components/ChoixPositionCarte";

export default function ModifierMaisonPage({ params }: { params: Promise<{ id: string }> }) {
  const profilAdmin = useProfilAdmin();
  const { id } = use(params);
  const router = useRouter();
  const [charge, setCharge] = useState(false);
  const [photos, setPhotos] = useState<string[]>([]);
  const [maquette3dUrl, setMaquette3dUrl] = useState<string | undefined>(undefined);
  const [immeubleId, setImmeubleId] = useState("");
  const [immeubles, setImmeubles] = useState<{ id: string; nom: string }[]>([]);
  const [enCours, setEnCours] = useState(false);
  const [maisonExistante, setMaisonExistante] = useState<Maison | null>(null);

  const [equipements, setEquipements] = useState<string[]>([]);
  const [gps, setGps] = useState<{ lat: number | null; lng: number | null }>({ lat: null, lng: null });
  const [form, setForm] = useState({
    titre: "",
    description: "",
    prix: 0,
    transaction: "vente" as Maison["transaction"],
    statut: "disponible" as Maison["statut"],
    pays: "",
    province: "",
    ville: "",
    quartier: "",
    chambres: 1,
    sallesDeBain: 1,
    superficie: 0,
    parking: false,
    piscine: false,
    jardin: false,
    meublee: false,
    climatisation: false,
    internet: false,
    visiteVirtuelle: false,
    whatsapp: "",
    telephone: "",
  });

  useEffect(() => {
    async function charger() {
      const maison = await getMaisonParId(id);
      if (maison) {
        setMaisonExistante(maison);
        setForm({
          titre: maison.titre,
          description: maison.description,
          prix: maison.prix,
          transaction: maison.transaction,
          statut: maison.statut,
          pays: maison.localisation.pays,
          province: maison.localisation.province,
          ville: maison.localisation.ville,
          quartier: maison.localisation.quartier || "",
          chambres: maison.chambres,
          sallesDeBain: maison.sallesDeBain,
          superficie: maison.superficie,
          parking: maison.parking,
          piscine: maison.piscine,
          jardin: maison.jardin,
          meublee: maison.meublee,
          climatisation: maison.climatisation,
          internet: maison.internet,
          visiteVirtuelle: maison.visiteVirtuelle,
          whatsapp: maison.contact.whatsapp,
          telephone: maison.contact.telephone,
        });
        setPhotos(maison.photos || []);
        setEquipements(maison.equipements || []);
        setGps({ lat: maison.latitude ?? null, lng: maison.longitude ?? null });
        setMaquette3dUrl(maison.maquette3dUrl);
        setImmeubleId(maison.immeubleId || "");
        getImmeubles().then((im) => setImmeubles(im.map((i) => ({ id: i.id, nom: i.nom }))));
      }
      setCharge(true);
    }
    charger();
  }, [id, router]);

  function champ(nom: string, valeur: any) {
    setForm((prev) => ({ ...prev, [nom]: valeur }));
  }

  async function handlePhotos(e: React.ChangeEvent<HTMLInputElement>) {
    const fichiers = e.target.files;
    if (!fichiers) return;

    setEnCours(true);
    const nouvellesPhotos: string[] = [];

    for (let i = 0; i < fichiers.length; i++) {
      try {
        const url = await uploaderPhoto(fichiers[i]);
        nouvellesPhotos.push(url);
      } catch (err) {
        alert(texteErreur(err));
      }
    }

    setPhotos((prev) => [...prev, ...nouvellesPhotos]);
    setEnCours(false);
  }

  function supprimerPhoto(index: number) {
    setPhotos((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    const maisonMaj: Maison = {
      // Colonne envoyee si elle existe deja en base (migration appliquee) ou si un equipement est choisi.
      equipements: maisonExistante?.equipements !== undefined || equipements.length > 0 ? equipements : undefined,
      ...(maisonExistante?.latitude !== undefined || gps.lat !== null ? { latitude: gps.lat, longitude: gps.lng } : {}),
      maquette3dUrl,
      id,
      titre: form.titre,
      description: form.description,
      prix: Number(form.prix),
      transaction: form.transaction,
      statut: form.statut,
      localisation: {
        pays: form.pays,
        province: form.province,
        ville: form.ville,
        quartier: form.quartier || undefined,
      },
      chambres: Number(form.chambres),
      sallesDeBain: Number(form.sallesDeBain),
      superficie: Number(form.superficie),
      parking: form.parking,
      piscine: form.piscine,
      jardin: form.jardin,
      meublee: form.meublee,
      climatisation: form.climatisation,
      internet: form.internet,
      visiteVirtuelle: form.visiteVirtuelle,
      photos: photos,
      panorama360Url: maisonExistante?.panorama360Url,
      panoramas: maisonExistante?.panoramas,
      immeubleId: immeubleId || undefined,
      contact: {
        whatsapp: form.whatsapp,
        telephone: form.telephone,
      },
    };

    try {
      await sauvegarderMaison(maisonMaj);
      router.push("/admin/dashboard");
    } catch (err) {
      alert(texteErreur(err));
    }
  }

  async function handleSupprimer() {
    const appartement = !!maisonExistante?.immeubleId;
    const resultat = await supprimerOuDemander({
      estPrincipal: profilAdmin.role === "principal",
      type: "maison",
      id,
      nom: form.titre || "Maison",
      // Maison independante : suppression directe (10 par 24 h) ; appartement : accord du principal.
      directPourSecondaire: !appartement,
      confirmation: appartement ? "Supprimer cet appartement definitivement ?" : "Supprimer cette maison definitivement ?",
      supprimer: () => supprimerMaison(id),
    });
    if (resultat === "supprime") router.push("/admin/dashboard");
  }

  if (!charge) return <main className="min-h-screen page-theme px-4 py-10">Chargement...</main>;

  return (
    <main className="min-h-screen page-theme px-4 py-10">
      <h1 className="mb-8 text-3xl font-bold">Modifier la maison</h1>

      <form onSubmit={handleSubmit} className="max-w-2xl space-y-5">
        <Champ label="Titre">
          <input required value={form.titre} onChange={(e) => champ("titre", e.target.value)} className="input" />
        </Champ>

        <Champ label="Description">
          <textarea required value={form.description} onChange={(e) => champ("description", e.target.value)} className="input min-h-24" />
        </Champ>

        <div className="grid grid-cols-2 gap-4">
          <Champ label="Prix">
            <input required type="number" value={form.prix} onChange={(e) => champ("prix", e.target.value)} className="input" />
          </Champ>
          <Champ label="Type de transaction">
            <select value={form.transaction} onChange={(e) => champ("transaction", e.target.value)} className="input">
              <option value="vente">A vendre</option>
              <option value="location">A louer</option>
              <option value="location_courte_duree">Courte duree</option>
            </select>
          </Champ>
        </div>

        <Champ label="Statut">
          <select value={form.statut} onChange={(e) => champ("statut", e.target.value)} className="input">
            <option value="disponible">Disponible</option>
            <option value="loue">Loue</option>
            <option value="vendu">Vendu</option>
            <option value="indisponible">Indisponible</option>
          </select>
        </Champ>

        <div className="grid grid-cols-3 gap-4">
          <Champ label="Pays">
            <input required value={form.pays} onChange={(e) => champ("pays", e.target.value)} className="input" />
          </Champ>
          <Champ label="Province/Etat">
            <input required value={form.province} onChange={(e) => champ("province", e.target.value)} className="input" />
          </Champ>
          <Champ label="Ville">
            <input required value={form.ville} onChange={(e) => champ("ville", e.target.value)} className="input" />
          </Champ>
        </div>

        <Champ label="Quartier (optionnel)">
          <input value={form.quartier} onChange={(e) => champ("quartier", e.target.value)} className="input" />
        </Champ>

        <div className="grid grid-cols-3 gap-4">
          <Champ label="Chambres">
            <input type="number" value={form.chambres} onChange={(e) => champ("chambres", e.target.value)} className="input" />
          </Champ>
          <Champ label="Salles de bain">
            <input type="number" value={form.sallesDeBain} onChange={(e) => champ("sallesDeBain", e.target.value)} className="input" />
          </Champ>
          <Champ label="Superficie (m2)">
            <input type="number" value={form.superficie} onChange={(e) => champ("superficie", e.target.value)} className="input" />
          </Champ>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <Case label="Parking" checked={form.parking} onChange={(v) => champ("parking", v)} />
          <Case label="Piscine" checked={form.piscine} onChange={(v) => champ("piscine", v)} />
          <Case label="Jardin" checked={form.jardin} onChange={(v) => champ("jardin", v)} />
          <Case label="Meublee" checked={form.meublee} onChange={(v) => champ("meublee", v)} />
          <Case label="Climatisation" checked={form.climatisation} onChange={(v) => champ("climatisation", v)} />
          <Case label="Internet" checked={form.internet} onChange={(v) => champ("internet", v)} />
          <Case label="Visite virtuelle" checked={form.visiteVirtuelle} onChange={(v) => champ("visiteVirtuelle", v)} />
        </div>

        <ChoixPositionCarte
          latitude={gps.lat}
          longitude={gps.lng}
          onChange={(lat, lng) => setGps({ lat, lng })}
          adresseSuggeree={[form.quartier, form.ville, form.pays].filter(Boolean).join(", ")}
        />
        <EditeurEquipements
          type="maison"
          valeur={equipements}
          onChange={setEquipements}
        />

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
                    onClick={() => supprimerPhoto(i)}
                    className="absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full bg-red-600 text-xs font-bold text-white"
                  >
                    X
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-4">
          <Champ label="WhatsApp (avec indicatif, sans +)">
            <input required value={form.whatsapp} onChange={(e) => champ("whatsapp", e.target.value)} className="input" />
          </Champ>
          <Champ label="Telephone">
            <input required value={form.telephone} onChange={(e) => champ("telephone", e.target.value)} className="input" />
          </Champ>
        </div>

        <div className="rounded-xl bg-white shadow-sm ring-1 ring-slate-200 p-5 text-slate-900">
          <label className="label text-slate-600">Immeuble (appartement d&apos;un projet de promoteur)</label>
          <select value={immeubleId} onChange={(e) => setImmeubleId(e.target.value)} className="input">
            <option value="">Aucun (maison independante)</option>
            {immeubles.map((im) => (
              <option key={im.id} value={im.id}>{im.nom}</option>
            ))}
          </select>
        </div>

        <EditeurMaquette3D url={maquette3dUrl} onChange={setMaquette3dUrl} />

        <div className="flex gap-4">
          <button type="submit" className="rounded-lg bg-blue-600 px-6 py-3 font-semibold hover:bg-blue-700 text-white">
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

function Champ({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="label text-slate-600">{label}</label>
      {children}
    </div>
  );
}

function Case({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center gap-2 rounded-lg bg-white shadow-sm ring-1 ring-slate-200 p-3 text-sm text-slate-900">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}