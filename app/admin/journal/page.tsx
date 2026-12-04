"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";

interface LigneJournal {
  id: number;
  created_at: string;
  auteur_email: string | null;
  action: string;
  cible_type: string;
  cible_nom: string | null;
}

const COULEURS_ACTION: Record<string, string> = {
  creation: "bg-emerald-600 text-white",
  modification: "bg-blue-600 text-white",
  suppression: "bg-red-600 text-white",
  gel: "bg-yellow-600 text-white",
  degel: "bg-emerald-600 text-white",
  permissions: "bg-purple-600 text-white",
  double_auth_retiree: "bg-slate-700 text-white",
};

// Journal des actions des administrateurs (page reservee au principal).
export default function JournalAdminPage() {
  const [lignes, setLignes] = useState<LigneJournal[]>([]);
  const [charge, setCharge] = useState(false);
  const [erreur, setErreur] = useState("");
  const [filtreAuteur, setFiltreAuteur] = useState("");

  useEffect(() => {
    async function charger() {
      const { data, error } = await supabase
        .from("journal_admin")
        .select("id, created_at, auteur_email, action, cible_type, cible_nom")
        .order("created_at", { ascending: false })
        .limit(500);
      if (error) setErreur("Chargement impossible : " + error.message);
      setLignes(data || []);
      setCharge(true);
    }
    charger();
  }, []);

  if (!charge) return <main className="min-h-screen page-theme px-4 py-10">Chargement...</main>;

  const auteurs = Array.from(new Set(lignes.map((l) => l.auteur_email || "systeme"))).sort();
  const visibles = filtreAuteur ? lignes.filter((l) => (l.auteur_email || "systeme") === filtreAuteur) : lignes;

  return (
    <main className="min-h-screen page-theme px-4 py-10">
      <Link href="/admin/dashboard" className="mb-6 inline-block text-slate-500 hover:text-slate-900">
        Retour au tableau de bord
      </Link>

      <h1 className="mb-2 text-3xl font-bold">Journal des actions</h1>
      <p className="mb-6 text-slate-500">Les 500 dernieres modifications du catalogue et des comptes administrateurs.</p>

      {erreur && <p role="alert" className="mb-6 rounded-lg border border-red-500/60 bg-red-500/10 p-4 text-sm text-red-700">{erreur}</p>}

      <select value={filtreAuteur} onChange={(e) => setFiltreAuteur(e.target.value)} className="input mb-6 max-w-xs">
        <option value="">Tous les administrateurs</option>
        {auteurs.map((a) => (
          <option key={a} value={a}>{a}</option>
        ))}
      </select>

      <div className="overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-slate-200 text-slate-900">
        {visibles.length === 0 && <p className="p-4 text-slate-500">Aucune action enregistree.</p>}
        {visibles.map((l) => (
          <div key={l.id} className="flex flex-wrap items-center gap-3 border-b border-slate-200 p-4 text-sm last:border-none">
            <span className="w-40 text-slate-500">{new Date(l.created_at).toLocaleString("fr-CA")}</span>
            <span className={(COULEURS_ACTION[l.action] || "bg-slate-200") + " rounded px-2 py-0.5 text-xs"}>{l.action}</span>
            <span className="text-slate-600">{l.cible_type}</span>
            <span className="font-semibold">{l.cible_nom || "-"}</span>
            <span className="ml-auto text-slate-500">{l.auteur_email || "systeme"}</span>
          </div>
        ))}
      </div>
    </main>
  );
}
