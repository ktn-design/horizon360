"use client";

import Traduit from "@/components/Traduit";
import FondDefilant from "@/components/FondDefilant";
import { useEffect, useState } from "react";
import Link from "next/link";
import { envoyerMessageContact, getHotelParId, getMaisonParId, getSalleParId } from "@/lib/store";
import { useLanguage } from "@/lib/LanguageContext";
import { useAuth } from "@/lib/AuthContext";
import { ouvrirConversation, profilClient, TypeBienFavori } from "@/lib/espaceClient";

export default function ContactPage() {
  const { t } = useLanguage();
  const { user } = useAuth();
  const [envoye, setEnvoye] = useState(false);
  const [conversationCreee, setConversationCreee] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState(false);
  const [form, setForm] = useState({ nom: "", email: "", telephone: "", message: "" });
  // Bien concerne (lien « Nous contacter » d'une fiche : /contact?type=maison&bien=...).
  const [bien, setBien] = useState<{ type?: TypeBienFavori; id: string; titre?: string } | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const id = params.get("bien");
    if (!id) return;
    const typeBrut = params.get("type");
    const type = typeBrut === "maison" || typeBrut === "hotel" || typeBrut === "salle" ? typeBrut : undefined;
    setBien({ type, id });
    if (!type) return;
    const charger = type === "maison" ? getMaisonParId : type === "hotel" ? getHotelParId : getSalleParId;
    charger(id).then((b) => b && setBien({ type, id, titre: b.titre }));
  }, []);

  // Client connecte : nom et email deja connus.
  useEffect(() => {
    if (!user) return;
    const profil = profilClient(user);
    setForm((prev) => ({
      ...prev,
      nom: prev.nom || profil.nom,
      email: prev.email || user.email || "",
      telephone: prev.telephone || profil.telephone,
    }));
  }, [user]);

  function champ(nom: string, valeur: string) {
    setForm((prev) => ({ ...prev, [nom]: valeur }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setEnCours(true);
    setErreur(false);
    try {
      if (user) {
        // Connecte : le message arrive dans la messagerie, la reponse aussi.
        const sujet = bien?.titre ? bien.titre : form.message.trim().slice(0, 60) + (form.message.trim().length > 60 ? "..." : "");
        const id = await ouvrirConversation({ user, sujet, message: form.message, typeBien: bien?.type, bienId: bien?.id });
        setConversationCreee(id);
      } else {
        await envoyerMessageContact({ ...form, bienId: bien?.id });
      }
      setEnvoye(true);
    } catch {
      setErreur(true);
    }
    setEnCours(false);
  }

  return (
    <main className="relative isolate min-h-screen page-theme px-4 py-10">
      <FondDefilant page="contact" />
      <h1 className="mb-8 text-3xl font-bold">{t("contact_titre")}</h1>

      {envoye ? (
        <div className="max-w-md rounded-xl bg-white shadow-sm ring-1 ring-slate-200 p-6 text-slate-900">
          <p className="text-lg font-semibold text-emerald-600">{t("contact_succes")}</p>
          <p className="mt-2 text-slate-600">{t("contact_reponse")}</p>
          {conversationCreee && (
            <Link
              href={"/mon-compte?onglet=messages&c=" + conversationCreee}
              className="mt-4 inline-block rounded-lg bg-blue-600 px-5 py-2 font-semibold hover:bg-blue-700 text-white"
            >
              {t("ec_contact_voir")}
            </Link>
          )}
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="max-w-md space-y-4">
          {bien?.titre && <p className="rounded-lg bg-white shadow-sm ring-1 ring-slate-200 px-4 py-3 text-sm text-slate-600"><Traduit texte={bien.titre} /></p>}
          {user && <p className="rounded-lg border border-blue-500/40 bg-blue-500/10 px-4 py-3 text-sm text-blue-800">{t("ec_contact_connecte")}</p>}

          {!user && (
            <>
              <div>
                <label className="label text-slate-600">{t("contact_nom")}</label>
                <input required value={form.nom} onChange={(e) => champ("nom", e.target.value)} className="input" />
              </div>
              <div>
                <label className="label text-slate-600">{t("contact_email")}</label>
                <input required type="email" value={form.email} onChange={(e) => champ("email", e.target.value)} className="input" />
              </div>
              <div>
                <label className="label text-slate-600">{t("contact_telephone")}</label>
                <input value={form.telephone} onChange={(e) => champ("telephone", e.target.value)} className="input" />
              </div>
            </>
          )}
          <div>
            <label className="label text-slate-600">{t("contact_message")}</label>
            <textarea required maxLength={4000} value={form.message} onChange={(e) => champ("message", e.target.value)} className="input min-h-32" />
          </div>

          {erreur && <p className="text-sm text-red-600">{t("contact_erreur")}</p>}

          <button type="submit" disabled={enCours} className="rounded-lg bg-blue-600 px-6 py-3 font-semibold hover:bg-blue-700 disabled:opacity-50 text-white">
            {enCours ? t("contact_envoi_cours") : t("contact_envoyer")}
          </button>
        </form>
      )}
    </main>
  );
}
