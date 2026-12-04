"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { getMessagesContact, marquerMessageLu, supprimerMessageContact, MessageContact } from "@/lib/store";
import {
  Conversation,
  changerStatutConversation,
  ecouterMessagerie,
  getConversations,
  ouvrirConversationAvecClient,
  supprimerConversation,
} from "@/lib/espaceClient";
import FilConversation from "@/components/FilConversation";

type Onglet = "conversations" | "contact";

const LIBELLES_FIL = {
  vous: "Vous (Horizon 360)",
  autre: "Client",
  ecrire: "Ecrire au client... (Entree : envoyer, Maj+Entree : a la ligne)",
  envoyer: "Envoyer",
  envoi: "Envoi...",
  erreur: "Le message n'a pas pu etre envoye. Reessayez.",
  fermee: "",
};

export default function MessagesAdminPage() {
  const [onglet, setOnglet] = useState<Onglet>("conversations");
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [active, setActive] = useState<string | null>(null);
  const [filtre, setFiltre] = useState<"toutes" | "non_lues" | "ouvertes" | "fermees">("toutes");
  const [messagesContact, setMessagesContact] = useState<MessageContact[]>([]);
  const [charge, setCharge] = useState(false);
  const [info, setInfo] = useState("");

  const chargerConversations = useCallback(async () => {
    setConversations(await getConversations());
  }, []);

  useEffect(() => {
    async function charger() {
      const [, m] = await Promise.all([chargerConversations(), getMessagesContact()]);
      setMessagesContact(m);
      setCharge(true);
    }
    charger();
    return ecouterMessagerie("admin-messages", chargerConversations);
  }, [chargerConversations]);

  async function handleMarquerLu(id: string) {
    await marquerMessageLu(id);
    setMessagesContact(await getMessagesContact());
  }

  async function handleSupprimerContact(id: string) {
    if (confirm("Supprimer ce message ?")) {
      await supprimerMessageContact(id);
      setMessagesContact(await getMessagesContact());
    }
  }

  // Message du formulaire de contact -> conversation dans l'espace client (si l'email a un compte).
  async function handleRepondreContact(msg: MessageContact) {
    const reponse = prompt("Votre reponse a " + msg.nom + " (elle apparaitra dans son espace client) :");
    if (!reponse || !reponse.trim()) return;
    try {
      const id = await ouvrirConversationAvecClient({
        email: msg.email,
        nom: msg.nom,
        sujet: "Votre message : " + msg.message.slice(0, 60) + (msg.message.length > 60 ? "..." : ""),
        message: reponse,
      });
      if (!id) {
        setInfo(
          msg.email + " n'a pas de compte client : repondez-lui par email (" + msg.email + ")" +
          (msg.telephone ? " ou par telephone (" + msg.telephone + ")." : ".")
        );
        return;
      }
      if (!msg.lu) await marquerMessageLu(msg.id);
      setMessagesContact(await getMessagesContact());
      await chargerConversations();
      setActive(id);
      setOnglet("conversations");
      setInfo("");
    } catch (e) {
      setInfo("Erreur : " + (e instanceof Error ? e.message : String(e)));
    }
  }

  async function basculerStatut(c: Conversation) {
    await changerStatutConversation(c.id, c.statut === "ouverte" ? "fermee" : "ouverte");
    await chargerConversations();
  }

  async function handleSupprimerConversation(c: Conversation) {
    if (!confirm("Supprimer definitivement la conversation « " + c.sujet + " » et tous ses messages ?")) return;
    await supprimerConversation(c.id);
    if (active === c.id) setActive(null);
    await chargerConversations();
  }

  if (!charge) return <main className="min-h-screen bg-gradient-to-b from-slate-100 via-white to-sky-50 px-4 py-10 text-slate-900">Chargement...</main>;

  const nonLuesConversations = conversations.reduce((t, c) => t + c.nonLusAdmin, 0);
  const nonLusContact = messagesContact.filter((m) => !m.lu).length;
  const conversationsFiltrees = conversations.filter((c) => {
    if (filtre === "non_lues") return c.nonLusAdmin > 0;
    if (filtre === "ouvertes") return c.statut === "ouverte";
    if (filtre === "fermees") return c.statut === "fermee";
    return true;
  });
  const conversationActive = conversations.find((c) => c.id === active) || null;
  const format = new Intl.DateTimeFormat("fr-CA", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

  return (
    <main className="min-h-screen bg-gradient-to-b from-slate-100 via-white to-sky-50 px-4 py-10 text-slate-900">
      <Link href="/admin/dashboard" className="mb-6 inline-block text-slate-500 hover:text-slate-900">
        Retour au tableau de bord
      </Link>

      <h1 className="mb-6 text-3xl font-bold">Messages</h1>

      <div className="mb-6 flex gap-1 rounded-xl bg-white shadow-sm ring-1 ring-slate-200 p-1 sm:w-fit">
        <BoutonOnglet actif={onglet === "conversations"} onClick={() => setOnglet("conversations")} compteur={nonLuesConversations}>
          Conversations clients ({conversations.length})
        </BoutonOnglet>
        <BoutonOnglet actif={onglet === "contact"} onClick={() => setOnglet("contact")} compteur={nonLusContact}>
          Formulaire de contact ({messagesContact.length})
        </BoutonOnglet>
      </div>

      {info && (
        <p role="alert" className="mb-6 rounded-lg border border-yellow-500/60 bg-yellow-500/10 p-4 text-sm text-amber-800">
          {info}
        </p>
      )}

      {onglet === "conversations" && (
        <div className="grid h-[72vh] min-h-[30rem] grid-cols-1 overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200 md:grid-cols-[22rem_1fr]">
          <div className={(conversationActive ? "hidden md:flex" : "flex") + " min-h-0 flex-col border-slate-200 md:border-r"}>
            <div className="flex flex-wrap gap-1 border-b border-slate-200 p-2">
              {([
                ["toutes", "Toutes"],
                ["non_lues", "Non lues"],
                ["ouvertes", "Ouvertes"],
                ["fermees", "Fermees"],
              ] as const).map(([v, l]) => (
                <button
                  key={v}
                  onClick={() => setFiltre(v)}
                  className={"rounded-lg px-3 py-1 text-xs " + (filtre === v ? "bg-blue-600 text-white" : "bg-slate-200 hover:bg-slate-300")}
                >
                  {l}
                </button>
              ))}
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">
              {conversationsFiltrees.length === 0 && <p className="p-4 text-sm text-slate-500">Aucune conversation.</p>}
              {conversationsFiltrees.map((c) => (
                <button
                  key={c.id}
                  onClick={() => setActive(c.id)}
                  className={"block w-full border-b border-slate-100 p-3 text-left " + (c.id === active ? "bg-slate-200" : "hover:bg-sky-50")}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className={"truncate text-sm " + (c.nonLusAdmin > 0 ? "font-bold" : "font-semibold")}>{c.clientNom || c.clientEmail}</p>
                    {c.nonLusAdmin > 0 && <span className="rounded-full bg-rose-500 text-white px-2 py-0.5 text-xs">{c.nonLusAdmin}</span>}
                  </div>
                  <p className="truncate text-xs text-slate-600">{c.sujet}</p>
                  <p className="mt-1 truncate text-xs text-slate-500">{c.apercu}</p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    {format.format(new Date(c.dernierMessageLe))}
                    {c.statut === "fermee" ? " · Fermee" : ""}
                  </p>
                </button>
              ))}
            </div>
          </div>

          <div className={(conversationActive ? "flex" : "hidden md:flex") + " min-h-0 flex-col"}>
            {conversationActive ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 p-3">
                  <div className="min-w-0">
                    <button onClick={() => setActive(null)} className="mb-1 text-xs text-slate-500 hover:text-slate-900 md:hidden">
                      ← Conversations
                    </button>
                    <p className="truncate font-semibold">{conversationActive.sujet}</p>
                    <p className="truncate text-xs text-slate-500">
                      {conversationActive.clientNom ? conversationActive.clientNom + " · " : ""}
                      <a href={"mailto:" + conversationActive.clientEmail} className="hover:text-slate-900">{conversationActive.clientEmail}</a>
                      {conversationActive.reservationId && (
                        <>
                          {" · "}
                          <Link href="/admin/reservations" className="text-blue-600 hover:text-blue-700">
                            Reservation {conversationActive.reservationId}
                          </Link>
                        </>
                      )}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => basculerStatut(conversationActive)} className="rounded-lg bg-slate-200 px-3 py-1 text-xs hover:bg-slate-300">
                      {conversationActive.statut === "ouverte" ? "Fermer" : "Rouvrir"}
                    </button>
                    <button onClick={() => handleSupprimerConversation(conversationActive)} className="rounded-lg bg-red-600 text-white px-3 py-1 text-xs hover:bg-red-700">
                      Supprimer
                    </button>
                  </div>
                </div>
                {conversationActive.statut === "fermee" && (
                  <p className="border-b border-slate-200 bg-amber-50 px-3 py-2 text-xs text-slate-500">
                    Conversation fermee : le client ne peut plus y ecrire. Votre reponse la rouvrira automatiquement.
                  </p>
                )}
                <div className="min-h-0 flex-1">
                  <FilConversation key={conversationActive.id} conversation={conversationActive} cote="admin" libelles={{ ...LIBELLES_FIL, autre: conversationActive.clientNom || conversationActive.clientEmail }} peutEcrireSiFermee />
                </div>
              </>
            ) : (
              <div className="flex flex-1 items-center justify-center p-6 text-center text-slate-500">
                Choisissez une conversation pour lire les messages et repondre.
              </div>
            )}
          </div>
        </div>
      )}

      {onglet === "contact" && (
        <div className="space-y-4">
          <p className="text-sm text-slate-500">
            Messages envoyes par le formulaire de contact. « Repondre » ouvre une conversation dans l&apos;espace client de la
            personne, si elle a un compte avec cet email.
          </p>
          {messagesContact.map((msg) => (
            <div key={msg.id} className={msg.lu ? "rounded-xl bg-white shadow-sm ring-1 ring-slate-200 p-5 opacity-60" : "rounded-xl border-l-4 border-blue-500 bg-white shadow-sm ring-1 ring-slate-200 p-5"}>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold">{msg.nom}</p>
                <div className="flex flex-wrap gap-2">
                  <button onClick={() => handleRepondreContact(msg)} className="rounded-lg bg-emerald-600 text-white px-3 py-1 text-xs hover:bg-emerald-700">
                    Repondre
                  </button>
                  {!msg.lu && (
                    <button onClick={() => handleMarquerLu(msg.id)} className="rounded-lg bg-blue-600 text-white px-3 py-1 text-xs hover:bg-blue-700">
                      Marquer comme lu
                    </button>
                  )}
                  <button onClick={() => handleSupprimerContact(msg.id)} className="rounded-lg bg-red-600 text-white px-3 py-1 text-xs hover:bg-red-700">
                    Supprimer
                  </button>
                </div>
              </div>
              <p className="text-sm text-slate-500">
                {msg.email} {msg.telephone && "- " + msg.telephone}
              </p>
              <p className="mt-2 whitespace-pre-wrap text-slate-600">{msg.message}</p>
            </div>
          ))}
          {messagesContact.length === 0 && <p className="text-slate-500">Aucun message pour l&apos;instant.</p>}
        </div>
      )}
    </main>
  );
}

function BoutonOnglet({ actif, onClick, compteur, children }: { actif: boolean; onClick: () => void; compteur: number; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={"flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold " + (actif ? "bg-blue-600 text-white" : "text-slate-600 hover:bg-slate-100")}
    >
      {children}
      {compteur > 0 && <span className="rounded-full bg-rose-500 px-2 py-0.5 text-xs text-white">{compteur}</span>}
    </button>
  );
}
