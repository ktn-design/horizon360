"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { getMaisons, getHotels, getSalles, gelerMaison } from "@/lib/store";
import { Maison, Hotel, Salle } from "@/types";
import { useProfilAdmin } from "@/components/GardeAdmin";
import { aPermission } from "@/lib/permissions";
import { getConversations } from "@/lib/espaceClient";
import { compterAvisEnAttente } from "@/lib/avis";
import { compterDemandesEnAttente } from "@/lib/controle";
import { supabase } from "@/lib/supabase";

export default function DashboardPage() {
  const profil = useProfilAdmin();
  const estPrincipal = profil.role === "principal";
  const voitMaisons = aPermission(profil, "maisons");
  const voitHotels = aPermission(profil, "hotels");
  const voitChambres = aPermission(profil, "chambres");
  const voitSalles = aPermission(profil, "salles");

  const [pret, setPret] = useState(false);
  const [refus, setRefus] = useState(false);
  const [maisons, setMaisons] = useState<Maison[]>([]);
  const [hotels, setHotels] = useState<Hotel[]>([]);
  const [salles, setSalles] = useState<Salle[]>([]);
  const [messagesNonLus, setMessagesNonLus] = useState(0);
  const [avisEnAttente, setAvisEnAttente] = useState(0);
  const [sansDoubleAuth, setSansDoubleAuth] = useState(false);
  const [demandesEnAttente, setDemandesEnAttente] = useState(0);

  useEffect(() => {
    // Arrivee apres une tentative d'ouvrir une section non attribuee (proxy.ts / GardeAdmin).
    setRefus(new URLSearchParams(window.location.search).get("refus") === "1");

    async function charger() {
      const [m, h, s] = await Promise.all([
        voitMaisons ? getMaisons() : Promise.resolve([]),
        voitHotels || voitChambres ? getHotels() : Promise.resolve([]),
        voitSalles ? getSalles() : Promise.resolve([]),
      ]);
      setMaisons(m);
      setHotels(h);
      setSalles(s);
      setPret(true);
    }
    charger();
  }, [voitMaisons, voitHotels, voitChambres, voitSalles]);

  // Messages clients en attente de reponse (administrateur principal uniquement).
  useEffect(() => {
    if (!estPrincipal) return;
    getConversations().then((c) => setMessagesNonLus(c.reduce((t, x) => t + x.nonLusAdmin, 0)));
    compterAvisEnAttente().then(setAvisEnAttente);
    compterDemandesEnAttente().then(setDemandesEnAttente);
    supabase.auth.mfa.listFactors().then(({ data }) => setSansDoubleAuth(!!data && !data.totp.some((f) => f.status === "verified")));
  }, [estPrincipal]);

  // Gel : le bien disparait du site public (ex. appartement deja loue) ; degel par le principal.
  async function basculerGel(maison: Maison) {
    const geler = !maison.gele;
    const question = geler
      ? "Geler « " + maison.titre + " » ? Il ne sera plus visible sur le site." + (estPrincipal ? "" : " Seul l'administrateur principal pourra le dégeler.")
      : "Dégeler « " + maison.titre + " » ? Il sera de nouveau visible sur le site.";
    if (!confirm(question)) return;
    try {
      await gelerMaison(maison.id, geler);
      setMaisons(await getMaisons());
    } catch (e) {
      alert(e instanceof Error ? e.message : "Erreur");
    }
  }

  if (!pret) return <main className="min-h-screen page-theme px-4 py-10">Chargement...</main>;

  const aucuneSection = !voitMaisons && !voitHotels && !voitChambres && !voitSalles;

  return (
    <main className="min-h-screen page-theme px-4 py-10">
      <h1 className="mb-8 text-3xl font-bold">Tableau de bord</h1>

      {estPrincipal && sansDoubleAuth && (
        <p className="mb-6 rounded-lg bg-amber-50 p-4 text-sm text-amber-900 ring-1 ring-amber-200">
          🔐 Protégez l&apos;administration : activez la <strong>vérification en deux étapes</strong> (code sur votre téléphone) dans{" "}
          <Link href="/admin/mon-compte" className="font-semibold underline">
            Mon compte et sécurité
          </Link>
          .
        </p>
      )}

      {refus && (
        <p role="alert" className="mb-6 rounded-lg border border-yellow-500/60 bg-yellow-500/10 p-4 text-sm text-amber-800">
          Vous n'avez pas acces a cette section. Demandez a l'administrateur principal de vous l'attribuer.
        </p>
      )}

      {aucuneSection && (
        <p className="mb-6 rounded-lg bg-white shadow-sm ring-1 ring-slate-200 p-4 text-sm text-slate-600">
          Aucune section ne vous est attribuee pour le moment. Contactez l'administrateur principal.
        </p>
      )}

      <div className="mb-10 flex flex-wrap gap-4">
        {voitMaisons && (
          <Link href="/admin/maisons/nouveau" className="rounded-lg bg-blue-600 px-5 py-3 font-semibold hover:bg-blue-700 text-white">
            + Ajouter une maison
          </Link>
        )}
        {voitHotels && (
          <Link href="/admin/hotels/nouveau" className="rounded-lg bg-blue-600 px-5 py-3 font-semibold hover:bg-blue-700 text-white">
            + Ajouter un hotel
          </Link>
        )}
        {voitSalles && (
          <Link href="/admin/salles/nouveau" className="rounded-lg bg-blue-600 px-5 py-3 font-semibold hover:bg-blue-700 text-white">
            + Ajouter une salle
          </Link>
        )}
        {voitMaisons && (
          <Link href="/admin/societes" className="rounded-lg bg-slate-100 px-5 py-3 font-semibold hover:bg-slate-300">
            Societes et immeubles
          </Link>
        )}
        {estPrincipal && (
          <>
            <Link href="/admin/parametres" className="rounded-lg bg-slate-100 px-5 py-3 font-semibold hover:bg-slate-300">
              Parametres du site
            </Link>
            <Link href="/admin/messages" className="flex items-center gap-2 rounded-lg bg-slate-100 px-5 py-3 font-semibold hover:bg-slate-300">
              Messages clients
              {messagesNonLus > 0 && <span className="rounded-full bg-rose-500 px-2 py-0.5 text-xs text-white">{messagesNonLus}</span>}
            </Link>
            <Link href="/admin/avis" className="flex items-center gap-2 rounded-lg bg-slate-100 px-5 py-3 font-semibold hover:bg-slate-300">
              Avis clients
              {avisEnAttente > 0 && <span className="rounded-full bg-amber-500 px-2 py-0.5 text-xs text-amber-950">{avisEnAttente} à valider</span>}
            </Link>
            <Link href="/admin/controle" className="flex items-center gap-2 rounded-lg bg-slate-100 px-5 py-3 font-semibold hover:bg-slate-300">
              🛡️ Contrôle
              {demandesEnAttente > 0 && <span className="rounded-full bg-amber-500 px-2 py-0.5 text-xs text-amber-950">{demandesEnAttente} suppression(s) à valider</span>}
            </Link>
            <Link href="/admin/notifications" className="rounded-lg bg-slate-100 px-5 py-3 font-semibold hover:bg-slate-300">
              🔔 Notifications
            </Link>
            <Link href="/admin/reservations" className="rounded-lg bg-slate-100 px-5 py-3 font-semibold hover:bg-slate-300">
              Reservations
            </Link>
            <Link href="/admin/statistiques" className="rounded-lg bg-slate-100 px-5 py-3 font-semibold hover:bg-slate-300">
              Statistiques
            </Link>
            <Link href="/admin/statistiques-visites" className="rounded-lg bg-slate-100 px-5 py-3 font-semibold hover:bg-slate-300">
              📊 Visites 360 et publicités
            </Link>
            <Link href="/admin/administrateurs" className="rounded-lg bg-slate-100 px-5 py-3 font-semibold hover:bg-slate-300">
              Administrateurs
            </Link>
            <Link href="/admin/journal" className="rounded-lg bg-slate-100 px-5 py-3 font-semibold hover:bg-slate-300">
              Journal des actions
            </Link>
          </>
        )}
      </div>

      {voitMaisons && (
        <>
          <h2 className="mb-4 text-xl font-semibold">Maisons ({maisons.length})</h2>
          <div className="mb-10 overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-slate-200 text-slate-900">
            {maisons.map((maison) => (
              <div key={maison.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 p-4 last:border-none">
                <div>
                  <p className="font-semibold">
                    {maison.titre}
                    {maison.gele && <span className="ml-2 rounded bg-sky-100 px-2 py-0.5 text-xs font-semibold text-sky-800">Gelé · invisible sur le site</span>}
                  </p>
                  <p className="text-sm text-slate-500">
                    {maison.immeubleId ? "Appartement - " : ""}
                    {maison.localisation.ville} - {maison.prix.toLocaleString("fr-CA")} dollars - {maison.statut}
                    {maison.gele && maison.gelePar ? " - gelé par " + maison.gelePar : ""}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {!maison.gele ? (
                    <button type="button" onClick={() => basculerGel(maison)} className="rounded-lg bg-sky-100 px-3 py-2 text-sm text-sky-900 hover:bg-sky-200">
                      Geler
                    </button>
                  ) : estPrincipal ? (
                    <button type="button" onClick={() => basculerGel(maison)} className="rounded-lg bg-sky-600 px-3 py-2 text-sm text-white hover:bg-sky-700">
                      Dégeler
                    </button>
                  ) : null}
                  <Link href={"/admin/visites/maison/" + maison.id} className="rounded-lg bg-amber-500 px-3 py-2 text-sm font-semibold text-slate-950 hover:bg-amber-400">
                    🎥 Faire visiter
                  </Link>
                  <Link href={"/admin/maisons/" + maison.id} className="rounded-lg bg-slate-100 px-3 py-2 text-sm hover:bg-slate-300">
                    Modifier
                  </Link>
                  <Link href={"/admin/maisons/" + maison.id + "/visite360"} className="rounded-lg bg-emerald-600 px-3 py-2 text-sm hover:bg-emerald-700 text-white">
                    Visite 360
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {(voitHotels || voitChambres) && (
        <>
          <h2 className="mb-4 text-xl font-semibold">Hotels ({hotels.length})</h2>
          <div className="mb-10 overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-slate-200 text-slate-900">
            {hotels.map((hotel) => (
              <div key={hotel.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 p-4 last:border-none">
                <div>
                  <p className="font-semibold">{hotel.titre}</p>
                  <p className="text-sm text-slate-500">{hotel.localisation.ville} - {hotel.statut}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link href={"/admin/visites/hotel/" + hotel.id} className="rounded-lg bg-amber-500 px-3 py-2 text-sm font-semibold text-slate-950 hover:bg-amber-400">
                    🎥 Faire visiter
                  </Link>
                  {voitHotels && (
                    <>
                      <Link href={"/admin/hotels/" + hotel.id} className="rounded-lg bg-slate-100 px-3 py-2 text-sm hover:bg-slate-300">
                        Modifier
                      </Link>
                      <Link href={"/admin/hotels/" + hotel.id + "/visite360"} className="rounded-lg bg-emerald-600 px-3 py-2 text-sm hover:bg-emerald-700 text-white">
                        Visite 360
                      </Link>
                    </>
                  )}
                  {voitChambres && (
                    <Link href={"/admin/hotels/" + hotel.id + "/chambres"} className="rounded-lg bg-purple-600 px-3 py-2 text-sm hover:bg-purple-700 text-white">
                      Chambres
                    </Link>
                  )}
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {voitSalles && (
        <>
          <h2 className="mb-4 text-xl font-semibold">Salles ({salles.length})</h2>
          <div className="overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-slate-200 text-slate-900">
            {salles.map((salle) => (
              <div key={salle.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 p-4 last:border-none">
                <div>
                  <p className="font-semibold">{salle.titre}</p>
                  <p className="text-sm text-slate-500">{salle.localisation.ville} - {salle.prix.toLocaleString("fr-CA")} dollars - {salle.statut}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link href={"/admin/visites/salle/" + salle.id} className="rounded-lg bg-amber-500 px-3 py-2 text-sm font-semibold text-slate-950 hover:bg-amber-400">
                    🎥 Faire visiter
                  </Link>
                  <Link href={"/admin/salles/" + salle.id} className="rounded-lg bg-slate-100 px-3 py-2 text-sm hover:bg-slate-300">
                    Modifier
                  </Link>
                  <Link href={"/admin/salles/" + salle.id + "/visite360"} className="rounded-lg bg-emerald-600 px-3 py-2 text-sm hover:bg-emerald-700 text-white">
                    Visite 360
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </main>
  );
}
