"use client";

import Traduit from "@/components/Traduit";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/AuthContext";
import { useLanguage } from "@/lib/LanguageContext";
import {
  getReservationsParEmail,
  getHotelParId,
  getSalleParId,
  getChambreParId,
  getMaisonParId,
  Reservation,
} from "@/lib/store";
import {
  Conversation,
  Favori,
  TypeBienFavori,
  ecouterMessagerie,
  getConversations,
  getMesFavoris,
  ouvrirConversation,
  profilClient,
  retirerFavori,
  sauvegarderProfilClient,
} from "@/lib/espaceClient";
import { imageOptimisee } from "@/lib/imageOptimisee";
import FilConversation from "@/components/FilConversation";
import ModalConnexion from "@/components/ModalConnexion";
import { chargerMonProfilAdmin } from "@/lib/sessionAdmin";

type Onglet = "apercu" | "reservations" | "favoris" | "messages" | "profil";
const ONGLETS: Onglet[] = ["apercu", "reservations", "favoris", "messages", "profil"];

interface ReservationAffichee extends Reservation {
  nomBien: string;
  nomChambre?: string;
}

interface FavoriAffiche extends Favori {
  titre?: string;
  photo?: string;
  lieu?: string;
}

// Date du jour au format AAAA-MM-JJ (heure locale), comparable aux dates des reservations.
function aujourdhui(): string {
  const d = new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}

function joursEntre(debut: string, fin: string): number {
  return Math.round((Date.parse(fin + "T00:00:00") - Date.parse(debut + "T00:00:00")) / 86400000);
}

function finReservation(r: Reservation): string {
  return r.dateFin || r.dateDebut;
}

function lienBien(typeBien: TypeBienFavori | "hotel" | "salle", id: string): string {
  if (typeBien === "maison") return "/maisons/" + id;
  if (typeBien === "hotel") return "/hotels/" + id;
  return "/salles/" + id;
}

export default function MonComptePage() {
  const { user, chargement, deconnexion } = useAuth();
  // Administrateur : rappel que les messages des clients se traitent dans Admin > Messages.
  const [estAdmin, setEstAdmin] = useState(false);
  useEffect(() => {
    if (!user) return;
    let actif = true;
    chargerMonProfilAdmin()
      .then((p) => actif && setEstAdmin(!!p && p.actif))
      .catch(() => {});
    return () => {
      actif = false;
    };
  }, [user]);
  const { t, langue } = useLanguage();

  const [onglet, setOnglet] = useState<Onglet>("apercu");
  const [reservations, setReservations] = useState<ReservationAffichee[]>([]);
  const [favoris, setFavoris] = useState<FavoriAffiche[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [conversationActive, setConversationActive] = useState<string | null>(null);
  const [nouvelleConversation, setNouvelleConversation] = useState<{ sujet: string; reservationId?: string } | null>(null);
  const [charge, setCharge] = useState(false);
  const [afficherConnexion, setAfficherConnexion] = useState(false);

  // Onglet et conversation choisis par l'adresse (?onglet=messages&c=...), pour les liens directs.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const o = params.get("onglet") as Onglet | null;
    if (o && ONGLETS.includes(o)) setOnglet(o);
    const c = params.get("c");
    if (c) setConversationActive(c);
  }, []);

  function changerOnglet(o: Onglet) {
    setOnglet(o);
    const url = new URL(window.location.href);
    url.searchParams.set("onglet", o);
    if (o !== "messages") url.searchParams.delete("c");
    window.history.replaceState(null, "", url.toString());
  }

  function ouvrirConversationId(id: string | null) {
    setConversationActive(id);
    setNouvelleConversation(null);
    const url = new URL(window.location.href);
    url.searchParams.set("onglet", "messages");
    if (id) url.searchParams.set("c", id);
    else url.searchParams.delete("c");
    window.history.replaceState(null, "", url.toString());
  }

  const idClient = user?.id;
  const chargerConversations = useCallback(async () => {
    if (!idClient) return;
    setConversations(await getConversations(idClient));
  }, [idClient]);

  const chargerFavoris = useCallback(async () => {
    const bruts = await getMesFavoris();
    const enrichis = await Promise.all(
      bruts.map(async (f): Promise<FavoriAffiche> => {
        const bien =
          f.typeBien === "maison" ? await getMaisonParId(f.bienId)
          : f.typeBien === "hotel" ? await getHotelParId(f.bienId)
          : await getSalleParId(f.bienId);
        if (!bien) return f;
        return {
          ...f,
          titre: bien.titre,
          photo: bien.photos[0],
          lieu: [bien.localisation.ville, bien.localisation.province].filter(Boolean).join(", "),
        };
      })
    );
    setFavoris(enrichis);
  }, []);

  useEffect(() => {
    if (chargement || !user?.email) return;
    const email = user.email;
    async function charger() {
      const brutes = await getReservationsParEmail(email);
      const enrichies = await Promise.all(
        brutes.map(async (r) => {
          let nomBien = "";
          let nomChambre: string | undefined;
          if (r.typeBien === "hotel") {
            const hotel = await getHotelParId(r.bienId);
            nomBien = hotel?.titre || "Hotel";
            if (r.chambreId) nomChambre = (await getChambreParId(r.chambreId))?.nom;
          } else {
            nomBien = (await getSalleParId(r.bienId))?.titre || "Salle";
          }
          return { ...r, nomBien, nomChambre };
        })
      );
      setReservations(enrichies);
      await Promise.all([chargerFavoris(), chargerConversations()]);
      setCharge(true);
    }
    charger();
  }, [user, chargement, chargerFavoris, chargerConversations]);

  // Conversations a jour en direct (nouvelle reponse de l'equipe).
  useEffect(() => {
    if (!user) return;
    return ecouterMessagerie("espace-client", chargerConversations);
  }, [user, chargerConversations]);

  const jour = aujourdhui();
  const { aVenir, passees } = useMemo(() => {
    const venir = reservations
      .filter((r) => finReservation(r) >= jour)
      .sort((a, b) => a.dateDebut.localeCompare(b.dateDebut));
    const passe = reservations.filter((r) => finReservation(r) < jour);
    return { aVenir: venir, passees: passe };
  }, [reservations, jour]);

  const prochaine = aVenir.find((r) => r.statut !== "refusee");
  const enAttente = aVenir.filter((r) => r.statut === "en_attente").length;
  const nonLus = conversations.reduce((total, c) => total + c.nonLusClient, 0);

  const formatDate = useMemo(
    () => new Intl.DateTimeFormat(langue === "en" ? "en-CA" : "fr-CA", { weekday: "short", day: "numeric", month: "long", year: "numeric" }),
    [langue]
  );
  const dateLisible = (d: string) => formatDate.format(new Date(d + "T00:00:00"));

  function texteCreneauPeriode(r: Reservation) {
    if (r.creneau) {
      const labels: Record<string, string> = {
        matin: t("ec_creneau_matin"),
        apres_midi: t("ec_creneau_apres_midi"),
        journee: t("ec_creneau_journee"),
      };
      return dateLisible(r.dateDebut) + " (" + (labels[r.creneau] || r.creneau) + ")";
    }
    return dateLisible(r.dateDebut) + " → " + dateLisible(r.dateFin);
  }

  function texteCompteARebours(r: Reservation): string {
    const n = joursEntre(jour, r.dateDebut);
    if (n < 0) return t("ec_sejour_en_cours");
    if (n === 0) return t("ec_aujourdhui");
    if (n === 1) return t("ec_demain");
    return t("ec_dans_jours").replace("{n}", String(n));
  }

  function classeStatut(statut: string) {
    if (statut === "confirmee") return "rounded-full bg-emerald-600 px-3 py-1 text-xs font-semibold text-white";
    if (statut === "refusee") return "rounded-full bg-red-600 px-3 py-1 text-xs font-semibold text-white";
    return "rounded-full bg-amber-500 px-3 py-1 text-xs font-semibold text-white";
  }

  function libelleStatut(statut: string) {
    if (statut === "confirmee") return t("compte_statut_confirmee");
    if (statut === "refusee") return t("compte_statut_refusee");
    return t("compte_statut_en_attente");
  }

  function libelleType(type: string) {
    if (type === "maison") return t("ec_type_maison");
    if (type === "hotel") return t("ec_type_hotel");
    return t("ec_type_salle");
  }

  function poserQuestion(r: ReservationAffichee) {
    changerOnglet("messages");
    setConversationActive(null);
    setNouvelleConversation({
      sujet: t("ec_question_resa") + " : " + r.nomBien + (r.nomChambre ? " — " + r.nomChambre : "") + " (" + r.dateDebut + ")",
      reservationId: r.id,
    });
  }

  async function handleRetirerFavori(f: Favori) {
    setFavoris((liste) => liste.filter((x) => !(x.typeBien === f.typeBien && x.bienId === f.bienId)));
    try {
      await retirerFavori(f.typeBien, f.bienId);
    } catch {
      chargerFavoris();
    }
  }

  if (chargement || (user && !charge)) {
    return <main className="min-h-screen page-theme px-4 py-10">{t("chargement")}</main>;
  }

  if (!user) {
    return (
      <main className="min-h-screen page-theme px-4 py-10">
        <div className="mx-auto max-w-lg rounded-2xl bg-white shadow-sm ring-1 ring-slate-200 p-8 text-center text-slate-900">
          <h1 className="mb-3 text-2xl font-bold">{t("ec_connexion_titre")}</h1>
          <p className="mb-6 text-slate-600">{t("ec_connexion_texte")}</p>
          <button onClick={() => setAfficherConnexion(true)} className="rounded-lg bg-blue-600 text-white px-6 py-3 font-semibold hover:bg-blue-700">
            {t("ec_se_connecter")}
          </button>
        </div>
        {afficherConnexion && <ModalConnexion onFerme={() => setAfficherConnexion(false)} />}
      </main>
    );
  }

  const profil = profilClient(user);
  const prenom = profil.nom.split(" ")[0];

  const libellesOnglets: Record<Onglet, string> = {
    apercu: t("ec_onglet_apercu"),
    reservations: t("ec_onglet_reservations"),
    favoris: t("ec_onglet_favoris"),
    messages: t("ec_onglet_messages"),
    profil: t("ec_onglet_profil"),
  };

  return (
    <main className="min-h-screen page-theme px-4 py-10">
      <div className="mx-auto max-w-5xl">
        <div className="relative mb-6 overflow-hidden rounded-3xl bg-blue-600 p-6 text-white shadow-lg sm:p-8">
          <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-white/10" />
          <h1 className="relative text-3xl font-bold">
            {t("ec_bonjour")}
            {prenom ? " " + prenom : ""} 👋
          </h1>
          <p className="relative mt-1 text-white/85">{t("ec_sous_titre")}</p>
        </div>

        <div role="tablist" className="mb-8 flex gap-1 overflow-x-auto rounded-xl bg-white shadow-sm ring-1 ring-slate-200 p-1 text-slate-900">
          {ONGLETS.map((o) => (
            <button
              key={o}
              role="tab"
              aria-selected={onglet === o}
              onClick={() => changerOnglet(o)}
              className={
                "flex shrink-0 items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition " +
                (onglet === o ? "bg-blue-600 text-white" : "text-slate-600 hover:bg-slate-50")
              }
            >
              {libellesOnglets[o]}
              {o === "messages" && nonLus > 0 && (
                <span className="rounded-full bg-rose-500 px-2 py-0.5 text-xs text-white">{nonLus}</span>
              )}
              {o === "favoris" && favoris.length > 0 && <span className="text-xs opacity-70">{favoris.length}</span>}
            </button>
          ))}
        </div>

        {/* ------------------------------ Apercu ------------------------------ */}
        {onglet === "apercu" && (
          <div className="space-y-6">
            <section className="rounded-2xl bg-white shadow-sm ring-1 ring-slate-200 p-6 text-slate-900">
              <h2 className="mb-4 text-lg font-semibold">{t("ec_rappels")}</h2>
              <div className="space-y-3">
                {prochaine && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-500/40 bg-blue-500/10 p-4">
                    <div>
                      <p className="text-xs uppercase tracking-wide text-blue-700">{t("ec_prochaine_resa")}</p>
                      <p className="mt-1 font-semibold">
                        {prochaine.nomBien}
                        {prochaine.nomChambre ? " — " + prochaine.nomChambre : ""}
                      </p>
                      <p className="text-sm text-slate-600">{texteCreneauPeriode(prochaine)}</p>
                    </div>
                    <span className="rounded-full bg-blue-600 px-4 py-2 text-sm font-bold text-white">{texteCompteARebours(prochaine)}</span>
                  </div>
                )}
                {nonLus > 0 && (
                  <button
                    onClick={() => changerOnglet("messages")}
                    className="flex w-full items-center justify-between gap-3 rounded-xl border border-blue-600/30 bg-blue-600/10 p-4 text-left hover:bg-blue-600/15"
                  >
                    <span>{t("ec_nouveaux_messages").replace("{n}", String(nonLus))}</span>
                    <span className="text-sm font-semibold text-blue-700">{t("ec_voir")}</span>
                  </button>
                )}
                {enAttente > 0 && (
                  <button
                    onClick={() => changerOnglet("reservations")}
                    className="flex w-full items-center justify-between gap-3 rounded-xl border border-yellow-500/40 bg-yellow-500/10 p-4 text-left hover:bg-yellow-500/20"
                  >
                    <span>{t("ec_demandes_attente").replace("{n}", String(enAttente))}</span>
                    <span className="text-sm font-semibold text-amber-700">{t("ec_voir")}</span>
                  </button>
                )}
                {!prochaine && nonLus === 0 && enAttente === 0 && <p className="text-slate-500">{t("ec_aucun_rappel")}</p>}
              </div>
            </section>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <CarteChiffre valeur={aVenir.length} libelle={t("ec_stat_reservations")} onClick={() => changerOnglet("reservations")} />
              <CarteChiffre valeur={favoris.length} libelle={t("ec_stat_favoris")} onClick={() => changerOnglet("favoris")} />
              <CarteChiffre valeur={conversations.length} libelle={t("ec_stat_messages")} onClick={() => changerOnglet("messages")} />
            </div>

            {favoris.length > 0 && (
              <section>
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-lg font-semibold">{t("ec_onglet_favoris")}</h2>
                  <button onClick={() => changerOnglet("favoris")} className="text-sm text-blue-600 hover:text-blue-700">
                    {t("ec_voir_tout")}
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  {favoris.slice(0, 3).map((f) => (
                    <CarteFavori key={f.typeBien + f.bienId} favori={f} libelleType={libelleType(f.typeBien)} indisponible={t("ec_bien_indisponible")} />
                  ))}
                </div>
              </section>
            )}
          </div>
        )}

        {/* --------------------------- Reservations --------------------------- */}
        {onglet === "reservations" && (
          <div className="space-y-8">
            {reservations.length === 0 && (
              <div className="rounded-2xl bg-white shadow-sm ring-1 ring-slate-200 p-6 text-slate-600">
                <p className="mb-4">{t("compte_aucune_reservation")}</p>
                <div className="flex flex-wrap gap-3">
                  <Link href="/salles" className="rounded-lg bg-blue-600 text-white px-4 py-2 text-sm font-semibold hover:bg-blue-700">
                    {t("accueil_salles")}
                  </Link>
                  <Link href="/maisons" className="rounded-lg bg-slate-100 px-4 py-2 text-sm font-semibold hover:bg-slate-200">
                    {t("accueil_maisons")}
                  </Link>
                </div>
              </div>
            )}
            {[
              { titre: t("ec_a_venir"), liste: aVenir },
              { titre: t("ec_passees"), liste: passees },
            ].map(
              (groupe) =>
                groupe.liste.length > 0 && (
                  <section key={groupe.titre}>
                    <h2 className="mb-3 text-lg font-semibold">
                      {groupe.titre} <span className="text-sm text-slate-500">({groupe.liste.length})</span>
                    </h2>
                    <div className="space-y-3">
                      {groupe.liste.map((r) => (
                        <div key={r.id} className="rounded-xl bg-white shadow-sm ring-1 ring-slate-200 p-5 text-slate-900">
                          <div className="mb-2 flex flex-wrap items-center gap-2">
                            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs">{libelleType(r.typeBien)}</span>
                            <span className={classeStatut(r.statut)}>{libelleStatut(r.statut)}</span>
                            {groupe.liste === aVenir && r.statut !== "refusee" && (
                              <span className="text-xs text-blue-700">{texteCompteARebours(r)}</span>
                            )}
                          </div>
                          <Link href={lienBien(r.typeBien, r.bienId)} className="font-semibold hover:text-blue-700">
                            {r.nomBien}
                            {r.nomChambre ? " — " + r.nomChambre : ""}
                          </Link>
                          <p className="mt-2 text-sm text-slate-600">{texteCreneauPeriode(r)}</p>
                          {r.extras && r.extras.length > 0 && (
                            <p className="mt-1 text-sm text-slate-500">+ {r.extras.map((e) => e.nom).join(", ")}</p>
                          )}
                          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                            {r.montant != null ? (
                              <p className="text-sm font-semibold text-emerald-600">{r.montant.toLocaleString("fr-CA")} $</p>
                            ) : (
                              <span />
                            )}
                            <button onClick={() => poserQuestion(r)} className="rounded-lg bg-slate-100 px-4 py-2 text-sm hover:bg-slate-200">
                              {t("ec_poser_question")}
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                )
            )}
          </div>
        )}

        {/* ------------------------------ Favoris ----------------------------- */}
        {onglet === "favoris" && (
          <div>
            {favoris.length === 0 ? (
              <p className="rounded-2xl bg-white shadow-sm ring-1 ring-slate-200 p-6 text-slate-600">{t("ec_aucun_favori")}</p>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {favoris.map((f) => (
                  <div key={f.typeBien + f.bienId} className="flex flex-col">
                    <CarteFavori favori={f} libelleType={libelleType(f.typeBien)} indisponible={t("ec_bien_indisponible")} />
                    <button
                      onClick={() => handleRetirerFavori(f)}
                      className="mt-2 rounded-lg bg-white shadow-sm ring-1 ring-slate-200 py-2 text-sm text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                    >
                      {t("ec_retirer")}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ----------------------------- Messages ----------------------------- */}
        {onglet === "messages" && estAdmin && (
          <p className="mb-4 rounded-xl bg-blue-50 p-4 text-sm text-blue-900 ring-1 ring-blue-200">
            {t("ec_admin_messages")}{" "}
            <Link href="/admin/messages" className="font-semibold underline">
              {t("ec_admin_messages_lien")}
            </Link>
          </p>
        )}
        {onglet === "messages" && (
          <EspaceMessages
            user={user}
            conversations={conversations}
            conversationActive={conversationActive}
            nouvelleConversation={nouvelleConversation}
            onChoisir={ouvrirConversationId}
            onNouvelle={() => {
              setConversationActive(null);
              setNouvelleConversation({ sujet: "" });
            }}
            onCreee={async (id) => {
              await chargerConversations();
              ouvrirConversationId(id);
            }}
          />
        )}

        {/* ------------------------------ Profil ------------------------------ */}
        {onglet === "profil" && <FormulaireProfil email={user.email || ""} nomInitial={profil.nom} telephoneInitial={profil.telephone} onDeconnexion={deconnexion} />}
      </div>
    </main>
  );
}

function CarteChiffre({ valeur, libelle, onClick }: { valeur: number; libelle: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="rounded-2xl border-l-4 border-blue-600 bg-white p-5 text-left text-slate-900 shadow-sm ring-1 ring-slate-200 transition hover:-translate-y-0.5 hover:shadow-md">
      <p className="text-3xl font-bold text-blue-600">{valeur}</p>
      <p className="mt-1 text-sm text-slate-500">{libelle}</p>
    </button>
  );
}

function CarteFavori({ favori, libelleType, indisponible }: { favori: FavoriAffiche; libelleType: string; indisponible: string }) {
  if (!favori.titre) {
    return (
      <div className="flex aspect-video items-center justify-center rounded-xl bg-white shadow-sm ring-1 ring-slate-200 p-4 text-center text-sm text-slate-500">
        {indisponible}
      </div>
    );
  }
  return (
    <Link href={lienBien(favori.typeBien, favori.bienId)} className="overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-slate-200 transition hover:bg-slate-50 text-slate-900">
      <div className="aspect-video bg-slate-100">
        {favori.photo && (
          <img src={imageOptimisee(favori.photo, 640)} alt={favori.titre} loading="lazy" decoding="async" className="h-full w-full object-cover" />
        )}
      </div>
      <div className="p-4">
        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs">{libelleType}</span>
        <p className="mt-2 font-semibold"><Traduit texte={favori.titre} /></p>
        {favori.lieu && <p className="text-sm text-slate-500">{favori.lieu}</p>}
      </div>
    </Link>
  );
}

function EspaceMessages({
  user,
  conversations,
  conversationActive,
  nouvelleConversation,
  onChoisir,
  onNouvelle,
  onCreee,
}: {
  user: NonNullable<ReturnType<typeof useAuth>["user"]>;
  conversations: Conversation[];
  conversationActive: string | null;
  nouvelleConversation: { sujet: string; reservationId?: string } | null;
  onChoisir: (id: string | null) => void;
  onNouvelle: () => void;
  onCreee: (id: string) => void;
}) {
  const { t, langue } = useLanguage();
  const active = conversations.find((c) => c.id === conversationActive) || null;
  const detailOuvert = !!active || !!nouvelleConversation;
  const formatDate = new Intl.DateTimeFormat(langue === "en" ? "en-CA" : "fr-CA", { day: "numeric", month: "short" });

  return (
    <div className="grid h-[70vh] min-h-[28rem] grid-cols-1 overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200 md:grid-cols-[18rem_1fr] text-slate-900">
      {/* Liste des conversations (sur telephone : cachee quand une conversation est ouverte) */}
      <div className={(detailOuvert ? "hidden md:flex" : "flex") + " min-h-0 flex-col border-slate-200 md:border-r"}>
        <div className="border-b border-slate-200 p-3">
          <button onClick={onNouvelle} className="w-full rounded-lg bg-blue-600 text-white py-2 text-sm font-semibold hover:bg-blue-700">
            + {t("ec_nouvelle_conversation")}
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {conversations.length === 0 && <p className="p-4 text-sm text-slate-500">{t("ec_aucune_conversation")}</p>}
          {conversations.map((c) => (
            <button
              key={c.id}
              onClick={() => onChoisir(c.id)}
              className={
                "block w-full border-b border-slate-100 p-3 text-left transition " +
                (c.id === conversationActive ? "bg-slate-100" : "hover:bg-sky-50")
              }
            >
              <div className="flex items-center justify-between gap-2">
                <p className={"truncate text-sm " + (c.nonLusClient > 0 ? "font-bold" : "font-semibold")}>{c.sujet}</p>
                {c.nonLusClient > 0 && <span className="rounded-full bg-rose-500 text-white px-2 py-0.5 text-xs">{c.nonLusClient}</span>}
              </div>
              <p className="mt-1 truncate text-xs text-slate-500">{c.apercu}</p>
              <p className="mt-1 text-[11px] text-slate-500">
                {formatDate.format(new Date(c.dernierMessageLe))}
                {c.statut === "fermee" ? " · " + t("ec_fermee") : ""}
              </p>
            </button>
          ))}
        </div>
      </div>

      {/* Detail */}
      <div className={(detailOuvert ? "flex" : "hidden md:flex") + " min-h-0 flex-col"}>
        {nouvelleConversation ? (
          <FormulaireNouvelleConversation
            key={nouvelleConversation.sujet + (nouvelleConversation.reservationId || "")}
            user={user}
            sujetInitial={nouvelleConversation.sujet}
            reservationId={nouvelleConversation.reservationId}
            onAnnuler={() => onChoisir(null)}
            onCreee={onCreee}
          />
        ) : active ? (
          <>
            <div className="flex items-center gap-3 border-b border-slate-200 p-3">
              <button onClick={() => onChoisir(null)} className="text-sm text-slate-500 hover:text-slate-900 md:hidden">
                {t("ec_retour_liste")}
              </button>
              <p className="truncate font-semibold">{active.sujet}</p>
            </div>
            <div className="min-h-0 flex-1">
              <FilConversation
                key={active.id}
                conversation={active}
                cote="client"
                langue={langue}
                libelles={{
                  vous: t("ec_vous"),
                  autre: t("ec_equipe"),
                  ecrire: t("ec_ecrire"),
                  envoyer: t("ec_envoyer"),
                  envoi: t("ec_envoi"),
                  erreur: t("ec_erreur_envoi"),
                  fermee: t("ec_conversation_fermee"),
                  repondre: t("ec_repondre"),
                  joindre: t("ec_joindre"),
                  emojis: t("ec_emojis"),
                  annuler: t("ec_annuler"),
                  aujourdhui: t("ec_aujourdhui"),
                  hier: t("ec_hier"),
                  tropLourd: t("ec_trop_lourd"),
                  fichier: t("ec_fichier"),
                  glisser: t("ec_glisser"),
                }}
              />
            </div>
          </>
        ) : (
          <div className="flex flex-1 items-center justify-center p-6 text-center text-slate-500">{t("ec_choisir_conversation")}</div>
        )}
      </div>
    </div>
  );
}

function FormulaireNouvelleConversation({
  user,
  sujetInitial,
  reservationId,
  onAnnuler,
  onCreee,
}: {
  user: NonNullable<ReturnType<typeof useAuth>["user"]>;
  sujetInitial: string;
  reservationId?: string;
  onAnnuler: () => void;
  onCreee: (id: string) => void;
}) {
  const { t } = useLanguage();
  const [sujet, setSujet] = useState(sujetInitial);
  const [message, setMessage] = useState("");
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState(false);

  async function envoyer(e: React.FormEvent) {
    e.preventDefault();
    setEnCours(true);
    setErreur(false);
    try {
      const id = await ouvrirConversation({ user, sujet, message, reservationId });
      onCreee(id);
    } catch {
      setErreur(true);
      setEnCours(false);
    }
  }

  return (
    <form onSubmit={envoyer} className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-5">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">{t("ec_nouvelle_conversation")}</h2>
        <button type="button" onClick={onAnnuler} className="text-sm text-slate-500 hover:text-slate-900">
          {t("ec_annuler")}
        </button>
      </div>
      <div>
        <label className="label text-slate-600">{t("ec_sujet")}</label>
        <input required maxLength={200} value={sujet} onChange={(e) => setSujet(e.target.value)} className="input" />
      </div>
      <div className="flex min-h-0 flex-1 flex-col">
        <label className="label text-slate-600">{t("ec_votre_message")}</label>
        <textarea required maxLength={4000} value={message} onChange={(e) => setMessage(e.target.value)} className="input min-h-40 flex-1" />
      </div>
      {erreur && <p className="text-sm text-red-600">{t("ec_erreur_envoi")}</p>}
      <button type="submit" disabled={enCours || !sujet.trim() || !message.trim()} className="rounded-lg bg-blue-600 text-white py-3 font-semibold hover:bg-blue-700 disabled:opacity-50">
        {enCours ? t("ec_envoi") : t("ec_envoyer")}
      </button>
    </form>
  );
}

function FormulaireProfil({
  email,
  nomInitial,
  telephoneInitial,
  onDeconnexion,
}: {
  email: string;
  nomInitial: string;
  telephoneInitial: string;
  onDeconnexion: () => Promise<void>;
}) {
  const { t } = useLanguage();
  const [nom, setNom] = useState(nomInitial);
  const [telephone, setTelephone] = useState(telephoneInitial);
  const [etat, setEtat] = useState<"" | "enCours" | "ok" | "erreur">("");

  async function enregistrer(e: React.FormEvent) {
    e.preventDefault();
    setEtat("enCours");
    try {
      await sauvegarderProfilClient({ nom, telephone });
      setEtat("ok");
    } catch {
      setEtat("erreur");
    }
  }

  return (
    <form onSubmit={enregistrer} className="max-w-md space-y-4 rounded-2xl bg-white shadow-sm ring-1 ring-slate-200 p-6 text-slate-900">
      <div>
        <label className="label text-slate-600">{t("ec_profil_email")}</label>
        <input value={email} disabled className="input opacity-70" />
      </div>
      <div>
        <label className="label text-slate-600">{t("ec_profil_nom")}</label>
        <input value={nom} onChange={(e) => { setNom(e.target.value); setEtat(""); }} maxLength={120} className="input" />
      </div>
      <div>
        <label className="label text-slate-600">{t("ec_profil_telephone")}</label>
        <input value={telephone} onChange={(e) => { setTelephone(e.target.value); setEtat(""); }} maxLength={40} className="input" />
      </div>
      {etat === "ok" && <p className="text-sm text-emerald-600">{t("ec_enregistre")}</p>}
      {etat === "erreur" && <p className="text-sm text-red-600">{t("contact_erreur")}</p>}
      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={etat === "enCours"} className="rounded-lg bg-blue-600 text-white px-6 py-3 font-semibold hover:bg-blue-700 disabled:opacity-50">
          {etat === "enCours" ? t("ec_envoi") : t("ec_enregistrer")}
        </button>
        <button type="button" onClick={onDeconnexion} className="rounded-lg bg-slate-100 px-6 py-3 font-semibold hover:bg-slate-200">
          {t("ec_deconnexion")}
        </button>
      </div>
    </form>
  );
}
