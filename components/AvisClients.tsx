"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/lib/AuthContext";
import { useLanguage } from "@/lib/LanguageContext";
import { profilClient } from "@/lib/espaceClient";
import { Avis, enregistrerMonAvis, getAvisPublies, getMonAvis, supprimerAvis } from "@/lib/avis";
import { texteErreur } from "@/lib/erreurs";
import ModalConnexion from "./ModalConnexion";

// Accueil : avis publies (note moyenne + cartes) et formulaire pour le client connecte.
// Chaque avis est verifie par l'administrateur principal avant publication.
export default function AvisClients() {
  const { user } = useAuth();
  const { t, langue } = useLanguage();
  const [avis, setAvis] = useState<Avis[]>([]);
  const [monAvis, setMonAvis] = useState<Avis | null>(null);
  const [formulaire, setFormulaire] = useState(false);
  const [connexion, setConnexion] = useState(false);
  const [ouvrirApresConnexion, setOuvrirApresConnexion] = useState(false);

  const charger = useCallback(async () => {
    setAvis(await getAvisPublies());
  }, []);

  useEffect(() => {
    let actif = true;
    getAvisPublies().then((a) => actif && setAvis(a));
    return () => {
      actif = false;
    };
  }, []);

  useEffect(() => {
    if (!user) return;
    let actif = true;
    getMonAvis(user.id).then((a) => {
      if (!actif) return;
      setMonAvis(a);
      if (ouvrirApresConnexion) {
        setOuvrirApresConnexion(false);
        setFormulaire(true);
      }
    });
    return () => {
      actif = false;
    };
  }, [user, ouvrirApresConnexion]);

  function ouvrir() {
    if (!user) {
      setOuvrirApresConnexion(true);
      setConnexion(true);
      return;
    }
    setFormulaire(true);
  }

  const moyenne = avis.length ? avis.reduce((s, a) => s + a.note, 0) / avis.length : 0;
  const monAvisVisible = user ? monAvis : null;

  return (
    <section id="avis" className="page-theme scroll-mt-4 px-4 py-16">
      <div className="mx-auto max-w-6xl">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-3xl font-bold">{t("avis_titre")}</h2>
            <p className="texte-doux mt-1">{t("avis_sous_titre")}</p>
            {avis.length > 0 && (
              <p className="mt-3 flex items-center gap-2 text-lg font-semibold">
                <Etoiles note={Math.round(moyenne)} libelle={moyenne.toFixed(1) + " " + t("avis_etoiles")} />
                {moyenne.toFixed(1).replace(".", langue === "fr" ? "," : ".")} / 5
                <span className="texte-doux text-sm font-normal">
                  ({avis.length} {t("avis_nombre")})
                </span>
              </p>
            )}
          </div>
          {!formulaire && (
            <button type="button" onClick={ouvrir} className="rounded-xl bg-blue-600 px-6 py-3 font-semibold text-white shadow hover:bg-blue-700">
              ★ {monAvisVisible ? t("avis_modifier") : t("avis_donner")}
            </button>
          )}
        </div>

        {monAvisVisible && !formulaire && (
          <p
            className={
              "mb-6 rounded-xl px-4 py-3 text-sm ring-1 " +
              (monAvisVisible.statut === "publie"
                ? "bg-emerald-50 text-emerald-800 ring-emerald-200"
                : monAvisVisible.statut === "refuse"
                  ? "bg-red-50 text-red-800 ring-red-200"
                  : "bg-amber-50 text-amber-900 ring-amber-200")
            }
          >
            {t(monAvisVisible.statut === "publie" ? "avis_statut_publie" : monAvisVisible.statut === "refuse" ? "avis_statut_refuse" : "avis_statut_en_attente")}
          </p>
        )}

        {formulaire && user && (
          <FormulaireAvis
            key={monAvis?.id || "nouveau"}
            existant={monAvis}
            nomParDefaut={profilClient(user).nom}
            onFini={(a) => {
              setMonAvis(a);
              setFormulaire(false);
              charger();
            }}
            onAnnule={() => setFormulaire(false)}
          />
        )}

        {avis.length === 0 ? (
          <p className="rounded-2xl bg-white p-8 text-center text-slate-600 shadow-sm ring-1 ring-slate-200">{t("avis_aucun")}</p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {avis.map((a) => (
              <CarteAvis key={a.id} avis={a} />
            ))}
          </div>
        )}
      </div>

      {connexion && <ModalConnexion onFerme={() => setConnexion(false)} />}
    </section>
  );
}

function CarteAvis({ avis }: { avis: Avis }) {
  const { t, langue } = useLanguage();
  const date = new Date(avis.createdAt).toLocaleDateString(langue === "en" ? "en-GB" : "fr-FR", { month: "long", year: "numeric" });
  return (
    <article className="flex flex-col rounded-2xl bg-white p-5 text-slate-900 shadow-sm ring-1 ring-slate-200">
      <Etoiles note={avis.note} libelle={avis.note + " " + t("avis_etoiles")} />
      <p className="mt-3 flex-1 whitespace-pre-line text-slate-700">« {avis.commentaire} »</p>
      <div className="mt-4 flex items-center gap-3 border-t border-slate-100 pt-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-600 font-bold text-white">
          {avis.nom.trim().charAt(0).toUpperCase()}
        </span>
        <div className="min-w-0">
          <p className="truncate font-semibold">{avis.nom}</p>
          <p className="truncate text-xs text-slate-500">
            {avis.ville ? avis.ville + " · " : ""}
            {date}
          </p>
        </div>
      </div>
      {avis.reponseAdmin && (
        <div className="mt-3 rounded-xl bg-slate-50 p-3 text-sm text-slate-700 ring-1 ring-slate-200">
          <p className="mb-1 text-xs font-semibold text-slate-500">{t("avis_reponse_equipe")}</p>
          {avis.reponseAdmin}
        </div>
      )}
    </article>
  );
}

export function Etoiles({ note, libelle, taille = "text-xl" }: { note: number; libelle: string; taille?: string }) {
  return (
    <span className={"inline-flex " + taille} role="img" aria-label={libelle}>
      {[1, 2, 3, 4, 5].map((i) => (
        <span key={i} aria-hidden="true" className={i <= note ? "text-amber-400" : "text-slate-300"}>
          ★
        </span>
      ))}
    </span>
  );
}

function FormulaireAvis({
  existant,
  nomParDefaut,
  onFini,
  onAnnule,
}: {
  existant: Avis | null;
  nomParDefaut: string;
  onFini: (a: Avis | null) => void;
  onAnnule: () => void;
}) {
  const { t } = useLanguage();
  const [note, setNote] = useState(existant?.note || 0);
  const [survol, setSurvol] = useState(0);
  const [nom, setNom] = useState(existant?.nom || nomParDefaut);
  const [ville, setVille] = useState(existant?.ville || "");
  const [commentaire, setCommentaire] = useState(existant?.commentaire || "");
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState("");
  const [merci, setMerci] = useState(false);

  async function envoyer(e: React.FormEvent) {
    e.preventDefault();
    setErreur("");
    if (note < 1) return setErreur(t("avis_note_requise"));
    if (commentaire.trim().length < 5) return setErreur(t("avis_commentaire_court"));
    setEnCours(true);
    try {
      const a = await enregistrerMonAvis({ existant, nom: nom || nomParDefaut, ville, note, commentaire });
      setMerci(true);
      setTimeout(() => onFini(a), 2500);
    } catch (err) {
      setErreur(texteErreur(err));
    }
    setEnCours(false);
  }

  async function supprimer() {
    if (!existant || !confirm(t("avis_confirmer_suppression"))) return;
    setEnCours(true);
    try {
      await supprimerAvis(existant.id);
      onFini(null);
    } catch (err) {
      setErreur(texteErreur(err));
      setEnCours(false);
    }
  }

  if (merci) {
    return <p className="mb-8 rounded-2xl bg-emerald-50 p-6 text-center font-semibold text-emerald-800 ring-1 ring-emerald-200">✓ {t("avis_merci")}</p>;
  }

  return (
    <form onSubmit={envoyer} className="mb-8 space-y-4 rounded-2xl bg-white p-6 text-slate-900 shadow-sm ring-1 ring-slate-200">
      <div>
        <p className="label text-slate-700">{t("avis_votre_note")}</p>
        <div className="flex gap-1" onMouseLeave={() => setSurvol(0)}>
          {[1, 2, 3, 4, 5].map((i) => (
            <button
              key={i}
              type="button"
              onClick={() => setNote(i)}
              onMouseEnter={() => setSurvol(i)}
              aria-label={i + " " + t("avis_etoiles")}
              aria-pressed={note === i}
              className={"text-4xl leading-none transition hover:scale-110 " + (i <= (survol || note) ? "text-amber-400" : "text-slate-300")}
            >
              ★
            </button>
          ))}
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label text-slate-700">{t("avis_votre_nom")}</label>
          <input value={nom} onChange={(e) => setNom(e.target.value)} maxLength={80} required className="input" />
        </div>
        <div>
          <label className="label text-slate-700">{t("avis_votre_ville")}</label>
          <input value={ville} onChange={(e) => setVille(e.target.value)} maxLength={80} className="input" />
        </div>
      </div>
      <div>
        <label className="label text-slate-700">{t("avis_votre_commentaire")}</label>
        <textarea
          value={commentaire}
          onChange={(e) => setCommentaire(e.target.value)}
          maxLength={1000}
          required
          placeholder={t("avis_placeholder")}
          className="input"
        />
        <p className="mt-1 text-right text-xs text-slate-500">{commentaire.length} / 1000</p>
      </div>
      {erreur && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{erreur}</p>}
      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={enCours} className="rounded-lg bg-blue-600 px-6 py-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
          {enCours ? t("avis_envoi") : t("avis_envoyer")}
        </button>
        <button type="button" onClick={onAnnule} disabled={enCours} className="rounded-lg bg-slate-100 px-5 py-3 font-semibold text-slate-700 hover:bg-slate-200">
          {t("avis_annuler")}
        </button>
        {existant && (
          <button type="button" onClick={supprimer} disabled={enCours} className="ml-auto rounded-lg px-4 py-3 text-sm font-semibold text-red-700 hover:bg-red-50">
            {t("avis_supprimer")}
          </button>
        )}
      </div>
    </form>
  );
}
