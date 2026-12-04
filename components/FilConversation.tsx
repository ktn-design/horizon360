"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Conversation,
  MessageConversation,
  ecouterMessagerie,
  envoyerMessage,
  getMessages,
  marquerConversationLue,
} from "@/lib/espaceClient";

interface Libelles {
  vous: string;
  autre: string;
  ecrire: string;
  envoyer: string;
  envoi: string;
  erreur: string;
  fermee: string;
}

// Fil de discussion d'une conversation, partage par l'espace client et par l'admin.
// cote = qui ecrit depuis cet ecran. Les nouveaux messages arrivent en direct.
// A monter avec key={conversation.id} : chaque conversation repart d'un fil vide.
export default function FilConversation({
  conversation,
  cote,
  libelles,
  langue = "fr",
  peutEcrireSiFermee = false,
}: {
  conversation: Conversation;
  cote: "client" | "admin";
  libelles: Libelles;
  langue?: "fr" | "en";
  peutEcrireSiFermee?: boolean;
}) {
  const [messages, setMessages] = useState<MessageConversation[]>([]);
  const [texte, setTexte] = useState("");
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState(false);
  const basRef = useRef<HTMLDivElement>(null);

  const charger = useCallback(async () => {
    const m = await getMessages(conversation.id);
    setMessages(m);
    const nonLus = m.some((x) => x.auteur !== cote && !x.lu);
    if (nonLus) marquerConversationLue(conversation.id);
  }, [conversation.id, cote]);

  useEffect(() => {
    charger();
    return ecouterMessagerie("fil-" + conversation.id, charger);
  }, [conversation.id, charger]);

  useEffect(() => {
    basRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length]);

  async function envoyer(e: React.FormEvent) {
    e.preventDefault();
    if (!texte.trim()) return;
    setEnCours(true);
    setErreur(false);
    try {
      await envoyerMessage(conversation.id, cote, texte);
      setTexte("");
      await charger();
    } catch {
      setErreur(true);
    }
    setEnCours(false);
  }

  const fermee = conversation.statut === "fermee" && !peutEcrireSiFermee;
  const format = new Intl.DateTimeFormat(langue === "en" ? "en-CA" : "fr-CA", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
        {messages.map((m) => {
          const deMoi = m.auteur === cote;
          return (
            <div key={m.id} className={deMoi ? "flex justify-end" : "flex justify-start"}>
              <div className={"max-w-[80%] rounded-2xl px-4 py-2 " + (deMoi ? "rounded-br-sm bg-blue-600" : "rounded-bl-sm bg-slate-700")}>
                <p className="mb-1 text-xs font-semibold opacity-80">{deMoi ? libelles.vous : libelles.autre}</p>
                <p className="whitespace-pre-wrap break-words text-sm">{m.contenu}</p>
                <p className="mt-1 text-right text-[11px] opacity-60">{format.format(new Date(m.creeLe))}</p>
              </div>
            </div>
          );
        })}
        <div ref={basRef} />
      </div>

      {fermee ? (
        <p className="border-t border-slate-700 p-4 text-sm text-slate-400">{libelles.fermee}</p>
      ) : (
        <form onSubmit={envoyer} className="border-t border-slate-700 p-3">
          {erreur && <p className="mb-2 text-sm text-red-400">{libelles.erreur}</p>}
          <div className="flex items-end gap-2">
            <textarea
              value={texte}
              onChange={(e) => setTexte(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  e.currentTarget.form?.requestSubmit();
                }
              }}
              placeholder={libelles.ecrire}
              rows={2}
              maxLength={4000}
              className="input min-h-12 flex-1 resize-none"
            />
            <button
              type="submit"
              disabled={enCours || !texte.trim()}
              className="rounded-lg bg-blue-600 px-5 py-3 text-sm font-semibold hover:bg-blue-700 disabled:opacity-50"
            >
              {enCours ? libelles.envoi : libelles.envoyer}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
