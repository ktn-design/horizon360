"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Avis, StatutAvis, getTousLesAvis, modererAvis, supprimerAvis } from "@/lib/avis";
import { Etoiles } from "@/components/AvisClients";
import { texteErreur } from "@/lib/erreurs";

const FILTRES: { id: StatutAvis | "tous"; nom: string }[] = [
  { id: "en_attente", nom: "À valider" },
  { id: "publie", nom: "Publiés" },
  { id: "refuse", nom: "Refusés" },
  { id: "tous", nom: "Tous" },
];

const STATUTS: Record<StatutAvis, { nom: string; classe: string }> = {
  en_attente: { nom: "En attente", classe: "bg-amber-100 text-amber-900" },
  publie: { nom: "Publié sur l'accueil", classe: "bg-emerald-100 text-emerald-800" },
  refuse: { nom: "Refusé", classe: "bg-red-100 text-red-800" },
};

// Admin principal : moderation des avis clients affiches sur l'accueil.
export default function AdminAvisPage() {
  const [avis, setAvis] = useState<Avis[] | null>(null);
  const [erreur, setErreur] = useState("");
  const [filtre, setFiltre] = useState<StatutAvis | "tous">("en_attente");

  const charger = useCallback(async () => {
    try {
      setAvis(await getTousLesAvis());
      setErreur("");
    } catch (e) {
      setErreur(texteErreur(e));
      setAvis([]);
    }
  }, []);

  useEffect(() => {
    let actif = true;
    getTousLesAvis()
      .then((a) => actif && setAvis(a))
      .catch((e) => {
        if (!actif) return;
        setErreur(texteErreur(e));
        setAvis([]);
      });
    return () => {
      actif = false;
    };
  }, []);

  async function action(fn: () => Promise<void>) {
    try {
      await fn();
      await charger();
    } catch (e) {
      alert(texteErreur(e));
    }
  }

  if (!avis) return <main className="min-h-screen page-theme px-4 py-10">Chargement...</main>;

  const liste = filtre === "tous" ? avis : avis.filter((a) => a.statut === filtre);
  const publies = avis.filter((a) => a.statut === "publie");
  const moyenne = publies.length ? publies.reduce((s, a) => s + a.note, 0) / publies.length : 0;

  return (
    <main className="min-h-screen page-theme px-4 py-10">
      <Link href="/admin/dashboard" className="mb-6 inline-block text-slate-500 hover:text-slate-900">
        ← Retour au tableau de bord
      </Link>
      <h1 className="text-3xl font-bold">Avis clients</h1>
      <p className="mt-1 text-slate-600">
        Les avis laissés par les clients connectés n&apos;apparaissent sur l&apos;accueil qu&apos;après votre validation.
        {publies.length > 0 && " Note moyenne publiée : " + moyenne.toFixed(1).replace(".", ",") + " / 5 (" + publies.length + " avis)."}
      </p>

      {erreur && <p className="mt-6 rounded-lg bg-red-50 p-4 text-sm text-red-700 ring-1 ring-red-200">{erreur}</p>}

      <div className="mt-6 flex flex-wrap gap-2">
        {FILTRES.map((f) => {
          const nb = f.id === "tous" ? avis.length : avis.filter((a) => a.statut === f.id).length;
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => setFiltre(f.id)}
              className={"rounded-full px-4 py-2 text-sm font-semibold " + (filtre === f.id ? "bg-blue-600 text-white" : "bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50")}
            >
              {f.nom} ({nb})
            </button>
          );
        })}
      </div>

      {liste.length === 0 ? (
        <p className="mt-6 rounded-2xl bg-white p-8 text-center text-slate-500 ring-1 ring-slate-200">Aucun avis ici.</p>
      ) : (
        <div className="mt-6 grid gap-4 lg:grid-cols-2">
          {liste.map((a) => (
            <CarteModeration key={a.id + a.modifieAt} avis={a} action={action} />
          ))}
        </div>
      )}
    </main>
  );
}

function CarteModeration({ avis, action }: { avis: Avis; action: (fn: () => Promise<void>) => Promise<void> }) {
  const [reponse, setReponse] = useState(avis.reponseAdmin || "");
  const statut = STATUTS[avis.statut];
  return (
    <article className="rounded-2xl bg-white p-5 text-slate-900 shadow-sm ring-1 ring-slate-200">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-semibold">
            {avis.nom}
            {avis.ville && <span className="font-normal text-slate-500"> · {avis.ville}</span>}
          </p>
          <p className="text-xs text-slate-500">
            {new Date(avis.modifieAt).toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" })}
          </p>
        </div>
        <span className={"rounded-full px-3 py-1 text-xs font-semibold " + statut.classe}>{statut.nom}</span>
      </div>
      <div className="mt-2">
        <Etoiles note={avis.note} libelle={avis.note + " étoile(s) sur 5"} />
      </div>
      <p className="mt-2 whitespace-pre-line text-slate-700">{avis.commentaire}</p>

      <div className="mt-4">
        <label className="label text-slate-600">Votre réponse publique (facultatif)</label>
        <textarea value={reponse} onChange={(e) => setReponse(e.target.value)} maxLength={1000} placeholder="Ex. : Merci pour votre confiance !" className="input min-h-[4rem]" />
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        {avis.statut !== "publie" && (
          <button type="button" onClick={() => action(() => modererAvis(avis.id, { statut: "publie", reponseAdmin: reponse }))} className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700">
            ✓ Publier
          </button>
        )}
        {avis.statut === "publie" && reponse !== (avis.reponseAdmin || "") && (
          <button type="button" onClick={() => action(() => modererAvis(avis.id, { reponseAdmin: reponse }))} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700">
            Enregistrer la réponse
          </button>
        )}
        {avis.statut !== "refuse" && (
          <button type="button" onClick={() => action(() => modererAvis(avis.id, { statut: "refuse" }))} className="rounded-lg bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-200">
            {avis.statut === "publie" ? "Retirer de l'accueil" : "Refuser"}
          </button>
        )}
        <button
          type="button"
          onClick={() => confirm("Supprimer définitivement cet avis ?") && action(() => supprimerAvis(avis.id))}
          className="ml-auto rounded-lg px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-50"
        >
          Supprimer
        </button>
      </div>
    </article>
  );
}
