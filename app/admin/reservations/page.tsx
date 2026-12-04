"use client";

import { enTetesAdmin } from "@/lib/sessionAdmin";

import { signalerEvenement } from "@/lib/notifications";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { getToutesReservations, changerStatutReservation, supprimerReservation, Reservation } from "@/lib/store";
import { envoyerEmail } from "@/lib/email";

export default function ReservationsAdminPage() {
  const router = useRouter();
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [charge, setCharge] = useState(false);
  const [enCoursConfirmation, setEnCoursConfirmation] = useState<string | null>(null);

  useEffect(() => {
    async function charger() {
      const r = await getToutesReservations();
      setReservations(r);
      setCharge(true);
    }
    charger();
  }, [router]);

  function texteCreneauPeriode(r: Reservation) {
    if (r.creneau) {
      const labels: Record<string, string> = { matin: "Matin", apres_midi: "Apres-midi", journee: "Journee complete" };
      return "le " + r.dateDebut + " (" + (labels[r.creneau] || r.creneau) + ")";
    }
    return "du " + r.dateDebut + " au " + r.dateFin;
  }

  async function handleConfirmer(r: Reservation) {
    setEnCoursConfirmation(r.id);
    try {
      const reponse = await fetch("/api/confirmer-reservation", {
        method: "POST",
        headers: await enTetesAdmin(),
        body: JSON.stringify({ id: r.id }),
      });
      if (!reponse.ok) {
        const d = await reponse.json().catch(() => ({}));
        alert("Confirmation impossible : " + (d.erreur || reponse.status));
      }
    } catch (err) {
      alert("Erreur lors de la confirmation.");
    }
    setReservations(await getToutesReservations());
    setEnCoursConfirmation(null);
  }

  async function handleRefuser(r: Reservation) {
    await changerStatutReservation(r.id, "refusee");
    signalerEvenement({ type: "statut_reservation", id: r.id });
    await envoyerEmail(
      r.emailClient,
      "Concernant votre reservation - Horizon 360",
      "<p>Bonjour " + r.nomClient + ",</p><p>Nous sommes desoles, votre demande de reservation " + texteCreneauPeriode(r) + " n'a pas pu etre confirmee.</p><p>N'hesitez pas a nous contacter pour choisir une autre disponibilite.</p><p>Horizon 360</p>"
    );
    setReservations(await getToutesReservations());
  }

  async function handleSupprimer(id: string) {
    if (confirm("Supprimer cette reservation ?")) {
      await supprimerReservation(id);
      setReservations(await getToutesReservations());
    }
  }

  if (!charge) return <main className="min-h-screen page-theme px-4 py-10">Chargement...</main>;

  return (
    <main className="min-h-screen page-theme px-4 py-10">
      <Link href="/admin/dashboard" className="mb-6 inline-block text-slate-500 hover:text-slate-900">
        Retour au tableau de bord
      </Link>

      <h1 className="mb-8 text-3xl font-bold">Reservations ({reservations.length})</h1>

      <div className="space-y-4">
        {reservations.map((r) => (
          <div key={r.id} className="rounded-xl bg-white shadow-sm ring-1 ring-slate-200 p-5 text-slate-900">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="mr-2 rounded-full bg-slate-100 px-3 py-1 text-xs uppercase">{r.typeBien}</span>
                <span className={
                  r.statut === "confirmee" ? "rounded-full bg-emerald-600 px-3 py-1 text-xs text-white" :
                  r.statut === "refusee" ? "rounded-full bg-red-600 px-3 py-1 text-xs text-white" :
                  "rounded-full bg-yellow-600 px-3 py-1 text-xs text-white"
                }>
                  {r.statut === "en_attente" ? "En attente" : r.statut === "confirmee" ? "Confirmee" : "Refusee"}
                </span>
              </div>
              <div className="flex gap-2">
                {r.statut === "en_attente" && (
                  <>
                    <button
                      onClick={() => handleConfirmer(r)}
                      disabled={enCoursConfirmation === r.id}
                      className="rounded-lg bg-emerald-600 px-3 py-1 text-xs hover:bg-emerald-700 disabled:opacity-50 text-white"
                    >
                      {enCoursConfirmation === r.id ? "Confirmation..." : "Confirmer"}
                    </button>
                    <button onClick={() => handleRefuser(r)} className="rounded-lg bg-red-600 px-3 py-1 text-xs hover:bg-red-700 text-white">
                      Refuser
                    </button>
                  </>
                )}
                <button onClick={() => handleSupprimer(r.id)} className="rounded-lg bg-slate-100 px-3 py-1 text-xs hover:bg-slate-300">
                  Supprimer
                </button>
              </div>
            </div>

            <p className="font-semibold">{r.nomClient}</p>
            <p className="text-sm text-slate-500">{r.emailClient} - {r.telephoneClient}</p>
            <p className="mt-2 text-sm text-slate-600">
              Du {r.dateDebut} au {r.dateFin}
              {r.creneau && " - Creneau: " + (r.creneau === "matin" ? "Matin" : r.creneau === "apres_midi" ? "Apres-midi" : "Journee complete")}
            </p>
            {r.nombrePersonnes && <p className="mt-1 text-sm text-slate-600">{r.nombrePersonnes} personne(s)</p>}
            {r.extras && r.extras.length > 0 && (
              <p className="mt-1 text-sm text-slate-600">
                Extras : {r.extras.map((e) => e.nom + (e.quantite > 1 ? " x" + e.quantite : "") + " (" + e.total.toLocaleString("fr-CA") + " $)").join(", ")}
              </p>
            )}
            {r.montant != null && <p className="mt-1 text-sm font-semibold text-emerald-600">Total : {r.montant.toLocaleString("fr-CA")} $</p>}
            {r.message && <p className="mt-2 text-sm text-slate-500">Message : {r.message}</p>}
            <p className="mt-2 text-xs text-slate-500">ID du bien : {r.bienId}</p>
          </div>
        ))}
      </div>

      {reservations.length === 0 && <p className="text-slate-500">Aucune reservation pour l'instant.</p>}
    </main>
  );
}