"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { enTetesAdmin } from "@/lib/sessionAdmin";
import { uploaderPhoto } from "@/lib/imageUtils";
import { texteErreur } from "@/lib/erreurs";
import { useHotelsVisibles } from "@/components/ReglagesSite";

interface Stats {
  configure: boolean;
  total: number;
  comptes: number;
  admins: number;
  parType: { maison: number; salle: number; hotel: number };
  villes: [string, number][];
}

const TYPES = [
  { id: "maison", nom: "Maisons" },
  { id: "salle", nom: "Salles" },
  { id: "hotel", nom: "Hôtels" },
] as const;

// Admin principal : envoyer une notification (publicite, promotion, annonce) aux abonnes.
export default function AdminNotificationsPage() {
  const hotelsVisibles = useHotelsVisibles();
  const [stats, setStats] = useState<Stats | null>(null);
  const [erreurStats, setErreurStats] = useState("");
  const [titre, setTitre] = useState("");
  const [message, setMessage] = useState("");
  const [titreEn, setTitreEn] = useState("");
  const [messageEn, setMessageEn] = useState("");
  const [anglais, setAnglais] = useState(false);
  const [lien, setLien] = useState("/");
  const [image, setImage] = useState("");
  const [types, setTypes] = useState<string[]>([]);
  const [villes, setVilles] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const [envoiImage, setEnvoiImage] = useState(false);
  const [resultat, setResultat] = useState<{ type: "ok" | "erreur"; texte: string } | null>(null);

  useEffect(() => {
    let actif = true;
    enTetesAdmin()
      .then((h) => fetch("/api/notifications/campagne", { headers: h }))
      .then(async (r) => {
        const d = await r.json();
        if (!actif) return;
        if (!r.ok) setErreurStats(d.erreur || "Erreur");
        else setStats(d);
      })
      .catch((e) => actif && setErreurStats(texteErreur(e)));
    return () => {
      actif = false;
    };
  }, []);

  async function ajouterImage(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setEnvoiImage(true);
    try {
      setImage(await uploaderPhoto(f));
    } catch (err) {
      alert(texteErreur(err));
    }
    setEnvoiImage(false);
  }

  const listeVilles = villes.split(/[,;]/).map((v) => v.trim()).filter(Boolean);
  const cibleTexte =
    types.length === 0 && listeVilles.length === 0
      ? "tous les abonnés"
      : "les abonnés intéressés par " +
        [types.length ? types.map((t) => TYPES.find((x) => x.id === t)?.nom).join(", ") : "", listeVilles.length ? "les villes : " + listeVilles.join(", ") : ""].filter(Boolean).join(" et ");

  async function envoyer(testAdmin: boolean) {
    if (!titre.trim() || !message.trim()) {
      setResultat({ type: "erreur", texte: "Écrivez un titre et un message." });
      return;
    }
    if (!testAdmin && !confirm("Envoyer cette notification à " + cibleTexte + " ? Elle ne pourra pas être annulée.")) return;
    setEnvoi(true);
    setResultat(null);
    try {
      const r = await fetch("/api/notifications/campagne", {
        method: "POST",
        headers: await enTetesAdmin(),
        body: JSON.stringify({
          titre,
          message,
          titreEn: anglais ? titreEn : "",
          messageEn: anglais ? messageEn : "",
          url: lien,
          image: image || undefined,
          types,
          villes: listeVilles,
          testAdmin,
        }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.erreur || "Erreur");
      setResultat({
        type: "ok",
        texte: testAdmin
          ? "Test envoyé à vos appareils administrateur (" + d.envoyes + " / " + d.cibles + ")."
          : "Notification envoyée : " + d.envoyes + " appareil(s) sur " + d.cibles + " ciblé(s).",
      });
    } catch (e) {
      setResultat({ type: "erreur", texte: texteErreur(e) });
    }
    setEnvoi(false);
  }

  return (
    <main className="min-h-screen page-theme px-4 py-10">
      <Link href="/admin/dashboard" className="mb-6 inline-block text-slate-500 hover:text-slate-900">
        ← Retour au tableau de bord
      </Link>
      <h1 className="text-3xl font-bold">🔔 Notifications</h1>
      <p className="mt-1 text-slate-600">Envoyez une annonce ou une publicité sur le téléphone et l&apos;ordinateur des personnes abonnées.</p>

      {erreurStats && <p className="mt-6 rounded-lg bg-red-50 p-4 text-sm text-red-700 ring-1 ring-red-200">{erreurStats}</p>}

      {stats && (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Chiffre valeur={stats.total} libelle="Appareils abonnés" />
          <Chiffre valeur={stats.comptes} libelle="dont clients connectés" />
          <Chiffre valeur={stats.parType.maison} libelle="intéressés par les maisons" />
          <Chiffre valeur={stats.parType.salle} libelle="intéressés par les salles" />
        </div>
      )}
      {stats && stats.villes.length > 0 && (
        <p className="mt-3 text-sm text-slate-600">
          Villes les plus suivies : {stats.villes.map(([v, n]) => v + " (" + n + ")").join(", ")}
        </p>
      )}
      {stats && !stats.configure && (
        <p className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">Les clés de notification ne sont pas configurées sur Vercel.</p>
      )}

      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_22rem]">
        <section className="space-y-5 rounded-2xl bg-white p-6 text-slate-900 shadow-sm ring-1 ring-slate-200">
          <div>
            <label className="label text-slate-700">Titre</label>
            <input value={titre} onChange={(e) => setTitre(e.target.value)} maxLength={80} placeholder="Ex. : 🎉 -20 % sur les salles ce week-end" className="input" />
          </div>
          <div>
            <label className="label text-slate-700">Message</label>
            <textarea value={message} onChange={(e) => setMessage(e.target.value)} maxLength={300} placeholder="Ex. : Réservez votre salle de fête avant dimanche et profitez de la réduction." className="input" />
            <p className="mt-1 text-right text-xs text-slate-500">{message.length} / 300</p>
          </div>

          <label className="flex items-center gap-2 text-sm font-semibold">
            <input type="checkbox" checked={anglais} onChange={(e) => setAnglais(e.target.checked)} />
            Ajouter une version anglaise (pour les visiteurs qui utilisent le site en anglais)
          </label>
          {anglais && (
            <div className="grid gap-4 rounded-xl bg-slate-50 p-4 ring-1 ring-slate-200">
              <div>
                <label className="label text-slate-700">Title (English)</label>
                <input value={titreEn} onChange={(e) => setTitreEn(e.target.value)} maxLength={80} className="input" />
              </div>
              <div>
                <label className="label text-slate-700">Message (English)</label>
                <textarea value={messageEn} onChange={(e) => setMessageEn(e.target.value)} maxLength={300} className="input" />
              </div>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label text-slate-700">Page ouverte au clic</label>
              <input value={lien} onChange={(e) => setLien(e.target.value)} placeholder="/salles ou https://..." className="input" />
              <p className="mt-1 text-xs text-slate-500">Ex. : /salles, /maisons, ou l&apos;adresse d&apos;une fiche.</p>
            </div>
            <div>
              <label className="label text-slate-700">Image (facultatif)</label>
              <input type="file" accept="image/*" onChange={ajouterImage} disabled={envoiImage} className="input" />
              {envoiImage && <p className="mt-1 text-xs text-slate-500">Envoi de l&apos;image...</p>}
              {image && (
                <button type="button" onClick={() => setImage("")} className="mt-1 text-xs font-semibold text-red-700 hover:underline">
                  Retirer l&apos;image
                </button>
              )}
            </div>
          </div>

          <div className="space-y-3 rounded-xl bg-slate-50 p-4 ring-1 ring-slate-200">
            <p className="font-semibold">Qui reçoit ?</p>
            <div className="flex flex-wrap gap-2">
              {TYPES.filter((t) => t.id !== "hotel" || hotelsVisibles).map((t) => {
                const coche = types.includes(t.id);
                return (
                  <button
                    key={t.id}
                    type="button"
                    aria-pressed={coche}
                    onClick={() => setTypes(coche ? types.filter((x) => x !== t.id) : [...types, t.id])}
                    className={"rounded-full px-3 py-1.5 text-sm font-semibold " + (coche ? "bg-blue-600 text-white" : "bg-white text-slate-700 ring-1 ring-slate-200")}
                  >
                    {t.nom}
                  </button>
                );
              })}
            </div>
            <input value={villes} onChange={(e) => setVilles(e.target.value)} placeholder="Villes (facultatif) : Kinshasa, Goma..." className="input" />
            <p className="text-sm text-slate-600">
              Destinataires : <strong>{cibleTexte}</strong>.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <button type="button" onClick={() => envoyer(false)} disabled={envoi} className="rounded-lg bg-blue-600 px-6 py-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
              {envoi ? "Envoi..." : "📣 Envoyer la notification"}
            </button>
            <button type="button" onClick={() => envoyer(true)} disabled={envoi} className="rounded-lg bg-slate-100 px-5 py-3 font-semibold text-slate-700 hover:bg-slate-200 disabled:opacity-50">
              M&apos;envoyer un test d&apos;abord
            </button>
          </div>
          {resultat && (
            <p className={"rounded-lg px-3 py-2 text-sm " + (resultat.type === "ok" ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700")}>{resultat.texte}</p>
          )}
          <p className="text-xs text-slate-500">
            Conseil : n&apos;envoyez pas plus d&apos;une ou deux publicités par semaine, sinon les gens désactivent les notifications.
          </p>
        </section>

        <aside>
          <p className="mb-2 text-sm font-semibold text-slate-600">Aperçu sur le téléphone</p>
          <div className="rounded-2xl bg-slate-800 p-4 text-white shadow-xl">
            <div className="rounded-xl bg-white/95 p-3 text-slate-900">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/logo-horizon360-icone.png" alt="" className="h-4 w-4 rounded" />
                Horizon 360 · maintenant
              </div>
              <p className="mt-1 font-semibold">{titre || "Titre de la notification"}</p>
              <p className="text-sm text-slate-700">{message || "Votre message apparaîtra ici."}</p>
              {image && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={image} alt="" className="mt-2 max-h-40 w-full rounded-lg object-cover" />
              )}
            </div>
          </div>
        </aside>
      </div>
    </main>
  );
}

function Chiffre({ valeur, libelle }: { valeur: number; libelle: string }) {
  return (
    <div className="rounded-2xl border-l-4 border-blue-600 bg-white p-4 text-slate-900 shadow-sm ring-1 ring-slate-200">
      <p className="text-3xl font-bold">{valeur}</p>
      <p className="text-sm text-slate-600">{libelle}</p>
    </div>
  );
}
