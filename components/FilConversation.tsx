"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Conversation,
  MessageConversation,
  PieceJointe,
  TAILLE_MAX_PIECE_JOINTE,
  TYPES_PIECES_JOINTES,
  ecouterMessagerie,
  envoyerMessage,
  getMessages,
  lienPieceJointe,
  marquerConversationLue,
  tailleLisible,
  televerserPieceJointe,
} from "@/lib/espaceClient";

export interface LibellesFil {
  vous: string;
  autre: string;
  ecrire: string;
  envoyer: string;
  envoi: string;
  erreur: string;
  fermee: string;
  repondre?: string;
  joindre?: string;
  emojis?: string;
  annuler?: string;
  aujourdhui?: string;
  hier?: string;
  tropLourd?: string;
  fichier?: string;
  glisser?: string;
}

const LIBELLES_DEFAUT: Required<Pick<LibellesFil, "repondre" | "joindre" | "emojis" | "annuler" | "aujourdhui" | "hier" | "tropLourd" | "fichier" | "glisser">> = {
  repondre: "Repondre",
  joindre: "Joindre un fichier",
  emojis: "Emojis",
  annuler: "Annuler",
  aujourdhui: "Aujourd'hui",
  hier: "Hier",
  tropLourd: "Fichier trop lourd (4 Mo maximum).",
  fichier: "Fichier",
  glisser: "Glissez un message vers la droite pour y repondre.",
};

const EMOJIS = [
  "😀", "😂", "😊", "😍", "🥰", "😎", "🤔", "😅", "😢", "😮", "🙏", "👍",
  "👎", "👏", "🙌", "💪", "🤝", "👋", "✅", "❌", "⭐", "🔥", "🎉", "❤️",
  "🏠", "🏡", "🏢", "🏨", "🛏️", "🛁", "🍽️", "🚗", "🅿️", "🏊", "🌳", "🔑",
  "📍", "🗺️", "📅", "⏰", "💰", "💳", "🧾", "📄", "📎", "📞", "✉️", "📷",
  "💍", "🎂", "🎊", "🥂", "🎵", "💐", "☀️", "🌙",
];

const SEUIL_GLISSEMENT = 60;

// Fil de discussion facon WhatsApp, partage par l'espace client et par l'admin.
// cote = qui ecrit depuis cet ecran. Les nouveaux messages arrivent en direct.
// A monter avec key={conversation.id} : chaque conversation repart d'un fil vide.
export default function FilConversation({
  conversation,
  cote,
  libelles: libellesRecus,
  langue = "fr",
  peutEcrireSiFermee = false,
}: {
  conversation: Conversation;
  cote: "client" | "admin";
  libelles: LibellesFil;
  langue?: "fr" | "en";
  peutEcrireSiFermee?: boolean;
}) {
  const libelles = { ...LIBELLES_DEFAUT, ...libellesRecus };
  const [messages, setMessages] = useState<MessageConversation[]>([]);
  const [texte, setTexte] = useState("");
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState("");
  const [reponseA, setReponseA] = useState<MessageConversation | null>(null);
  const [fichier, setFichier] = useState<File | null>(null);
  const [emojisOuverts, setEmojisOuverts] = useState(false);
  const [surligne, setSurligne] = useState<string | null>(null);
  const basRef = useRef<HTMLDivElement>(null);
  const zoneTexteRef = useRef<HTMLTextAreaElement>(null);
  const champFichierRef = useRef<HTMLInputElement>(null);

  const charger = useCallback(async () => {
    const m = await getMessages(conversation.id);
    setMessages(m);
    if (m.some((x) => x.auteur !== cote && !x.lu)) marquerConversationLue(conversation.id);
  }, [conversation.id, cote]);

  useEffect(() => {
    charger();
    return ecouterMessagerie("fil-" + conversation.id, charger);
  }, [conversation.id, charger]);

  useEffect(() => {
    basRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length]);

  // Zone de texte qui grandit avec le message (jusqu'a ~6 lignes).
  useEffect(() => {
    const zone = zoneTexteRef.current;
    if (!zone) return;
    zone.style.height = "auto";
    zone.style.height = Math.min(zone.scrollHeight, 160) + "px";
  }, [texte]);

  function choisirReponse(m: MessageConversation) {
    setReponseA(m);
    zoneTexteRef.current?.focus();
  }

  function insererEmoji(emoji: string) {
    const zone = zoneTexteRef.current;
    if (!zone) {
      setTexte((t) => t + emoji);
      return;
    }
    const debut = zone.selectionStart ?? texte.length;
    const fin = zone.selectionEnd ?? texte.length;
    const nouveau = texte.slice(0, debut) + emoji + texte.slice(fin);
    setTexte(nouveau);
    requestAnimationFrame(() => {
      zone.focus();
      zone.setSelectionRange(debut + emoji.length, debut + emoji.length);
    });
  }

  function choisirFichier(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    if (f.size > TAILLE_MAX_PIECE_JOINTE) {
      setErreur(libelles.tropLourd);
      return;
    }
    setErreur("");
    setFichier(f);
  }

  function allerAuMessage(id: string) {
    document.getElementById("msg-" + id)?.scrollIntoView({ behavior: "smooth", block: "center" });
    setSurligne(id);
    setTimeout(() => setSurligne((s) => (s === id ? null : s)), 1600);
  }

  async function envoyer(e?: React.FormEvent) {
    e?.preventDefault();
    if (!texte.trim() && !fichier) return;
    setEnCours(true);
    setErreur("");
    try {
      let pieceJointe: PieceJointe | undefined;
      if (fichier) pieceJointe = await televerserPieceJointe(conversation.id, fichier);
      await envoyerMessage(conversation.id, cote, texte, { reponseA: reponseA?.id, pieceJointe });
      setTexte("");
      setFichier(null);
      setReponseA(null);
      setEmojisOuverts(false);
      await charger();
    } catch (err) {
      setErreur(err instanceof Error && err.message === "trop_lourd" ? libelles.tropLourd : libelles.erreur);
    }
    setEnCours(false);
  }

  const fermee = conversation.statut === "fermee" && !peutEcrireSiFermee;
  const locale = langue === "en" ? "en-CA" : "fr-CA";
  const formatHeure = new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit" });
  const formatJour = new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long" });

  function libelleJour(date: Date): string {
    const aujourdhui = new Date();
    const hier = new Date();
    hier.setDate(hier.getDate() - 1);
    if (date.toDateString() === aujourdhui.toDateString()) return libelles.aujourdhui;
    if (date.toDateString() === hier.toDateString()) return libelles.hier;
    return formatJour.format(date);
  }

  const parId = new Map(messages.map((m) => [m.id, m]));
  // Separateur « Aujourd'hui / Hier / date » devant le premier message de chaque jour.
  const debutsDeJour = new Set(
    messages
      .filter((m, i) => i === 0 || new Date(m.creeLe).toDateString() !== new Date(messages[i - 1].creeLe).toDateString())
      .map((m) => m.id)
  );

  return (
    <div className="flex h-full min-h-0 flex-col bg-slate-100 text-slate-900">
      <div
        className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 py-4 sm:px-6"
        style={{
          backgroundImage:
            "radial-gradient(rgba(15,23,42,0.05) 1px, transparent 1px), radial-gradient(rgba(15,23,42,0.035) 1px, transparent 1px)",
          backgroundSize: "22px 22px, 22px 22px",
          backgroundPosition: "0 0, 11px 11px",
        }}
      >
        {messages.length > 1 && !fermee && (
          <p className="mx-auto mb-3 w-fit rounded-lg bg-white px-3 py-1 text-center text-xs text-slate-600 shadow-sm sm:hidden">
            {libelles.glisser}
          </p>
        )}
        {messages.map((m) => {
          const date = new Date(m.creeLe);
          const separateur = debutsDeJour.has(m.id);
          return (
            <div key={m.id}>
              {separateur && (
                <div className="my-3 flex justify-center">
                  <span className="rounded-lg bg-white/90 px-3 py-1 text-xs font-medium text-slate-600 shadow-sm">{libelleJour(date)}</span>
                </div>
              )}
              <Bulle
                message={m}
                deMoi={m.auteur === cote}
                citation={m.reponseA ? parId.get(m.reponseA) : undefined}
                cote={cote}
                libelles={libelles}
                heure={formatHeure.format(date)}
                surligne={surligne === m.id}
                peutRepondre={!fermee}
                onRepondre={() => choisirReponse(m)}
                onCitation={allerAuMessage}
              />
            </div>
          );
        })}
        <div ref={basRef} />
      </div>

      {fermee ? (
        <p className="border-t border-slate-200 bg-white p-4 text-center text-sm text-slate-500">{libelles.fermee}</p>
      ) : (
        <form onSubmit={envoyer} className="relative border-t border-slate-200 bg-slate-50 p-2 sm:p-3">
          {emojisOuverts && (
            <div className="absolute bottom-full left-2 right-2 mb-2 grid max-h-56 grid-cols-8 gap-1 overflow-y-auto rounded-2xl bg-white p-3 shadow-xl ring-1 ring-slate-200 sm:right-auto sm:w-96 sm:grid-cols-10 text-slate-900">
              {EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => insererEmoji(emoji)}
                  className="rounded-lg p-1 text-2xl transition hover:scale-110 hover:bg-slate-100"
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}

          {reponseA && (
            <div className="mb-2 flex items-start gap-2 rounded-xl bg-white p-2 shadow-sm text-slate-900">
              <div className={"min-w-0 flex-1 border-l-4 pl-2 " + (reponseA.auteur === cote ? "border-blue-600" : "border-slate-400")}>
                <p className={"text-xs font-semibold " + (reponseA.auteur === cote ? "text-blue-700" : "text-blue-700")}>
                  {reponseA.auteur === cote ? libelles.vous : libelles.autre}
                </p>
                <p className="truncate text-sm text-slate-600">{resume(reponseA, libelles.fichier)}</p>
              </div>
              <button type="button" onClick={() => setReponseA(null)} aria-label={libelles.annuler} className="rounded-full p-1 text-slate-500 hover:bg-slate-100">
                <IconeFermer />
              </button>
            </div>
          )}

          {fichier && (
            <div className="mb-2 flex items-center gap-3 rounded-xl bg-white p-2 shadow-sm text-slate-900">
              <IconeDocument type={fichier.type} nom={fichier.name} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{fichier.name}</p>
                <p className="text-xs text-slate-500">{tailleLisible(fichier.size)}</p>
              </div>
              <button type="button" onClick={() => setFichier(null)} aria-label={libelles.annuler} className="rounded-full p-1 text-slate-500 hover:bg-slate-100">
                <IconeFermer />
              </button>
            </div>
          )}

          {erreur && <p className="mb-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{erreur}</p>}

          <div className="flex items-end gap-1 sm:gap-2">
            <button
              type="button"
              onClick={() => setEmojisOuverts((o) => !o)}
              aria-label={libelles.emojis}
              title={libelles.emojis}
              className={"rounded-full p-2 text-slate-500 transition hover:bg-slate-200 " + (emojisOuverts ? "bg-slate-200 text-slate-800" : "")}
            >
              <IconeSourire />
            </button>
            <button
              type="button"
              onClick={() => champFichierRef.current?.click()}
              aria-label={libelles.joindre}
              title={libelles.joindre}
              className="rounded-full p-2 text-slate-500 transition hover:bg-slate-200"
            >
              <IconeTrombone />
            </button>
            <input ref={champFichierRef} type="file" accept={TYPES_PIECES_JOINTES} onChange={choisirFichier} className="hidden" />

            <textarea
              ref={zoneTexteRef}
              value={texte}
              onChange={(e) => setTexte(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !("ontouchstart" in window)) {
                  e.preventDefault();
                  envoyer();
                }
                if (e.key === "Escape") {
                  setReponseA(null);
                  setEmojisOuverts(false);
                }
              }}
              placeholder={libelles.ecrire}
              rows={1}
              maxLength={4000}
              className="max-h-40 min-h-11 flex-1 resize-none rounded-3xl border-0 bg-white px-4 py-2.5 text-[15px] text-slate-900 placeholder:text-slate-400 shadow-sm outline-none focus:ring-2 focus:ring-blue-500"
            />
            <button
              type="submit"
              disabled={enCours || (!texte.trim() && !fichier)}
              aria-label={enCours ? libelles.envoi : libelles.envoyer}
              title={libelles.envoyer}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-blue-600 text-white shadow transition hover:bg-blue-700 disabled:bg-slate-300"
            >
              {enCours ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" /> : <IconeEnvoyer />}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

function resume(m: MessageConversation, libelleFichier: string): string {
  if (m.contenu.trim()) return m.contenu;
  if (m.pieceJointe) return "📎 " + (m.pieceJointe.nom || libelleFichier);
  return "";
}

function Bulle({
  message: m,
  deMoi,
  citation,
  cote,
  libelles,
  heure,
  surligne,
  peutRepondre,
  onRepondre,
  onCitation,
}: {
  message: MessageConversation;
  deMoi: boolean;
  citation?: MessageConversation;
  cote: "client" | "admin";
  libelles: LibellesFil & typeof LIBELLES_DEFAUT;
  heure: string;
  surligne: boolean;
  peutRepondre: boolean;
  onRepondre: () => void;
  onCitation: (id: string) => void;
}) {
  const [decalage, setDecalage] = useState(0);
  const depart = useRef<{ x: number; y: number; actif: boolean } | null>(null);

  // Glisser vers la droite (doigt) pour repondre, comme sur WhatsApp.
  function debut(e: React.PointerEvent) {
    if (!peutRepondre || e.pointerType === "mouse") return;
    depart.current = { x: e.clientX, y: e.clientY, actif: false };
  }
  function mouvement(e: React.PointerEvent) {
    const d = depart.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (!d.actif) {
      if (Math.abs(dy) > 12) {
        depart.current = null;
        setDecalage(0);
        return;
      }
      if (dx > 12) d.actif = true;
    }
    if (d.actif) setDecalage(Math.max(0, Math.min(dx, 90)));
  }
  function fin() {
    if (depart.current?.actif && decalage >= SEUIL_GLISSEMENT) {
      onRepondre();
      navigator.vibrate?.(15);
    }
    depart.current = null;
    setDecalage(0);
  }

  return (
    <div
      id={"msg-" + m.id}
      className={"group relative flex items-center py-0.5 " + (deMoi ? "justify-end" : "justify-start")}
      style={{ touchAction: "pan-y" }}
      onPointerDown={debut}
      onPointerMove={mouvement}
      onPointerUp={fin}
      onPointerCancel={fin}
    >
      {/* Icone de reponse qui apparait pendant le glissement */}
      {decalage > 0 && (
        <span
          className="absolute left-1 flex h-8 w-8 items-center justify-center rounded-full bg-white text-slate-600 shadow"
          style={{ opacity: Math.min(1, decalage / SEUIL_GLISSEMENT), transform: "scale(" + (0.6 + Math.min(0.4, decalage / 150)) + ")" }}
        >
          <IconeRepondre />
        </span>
      )}

      {/* Bouton Repondre au survol (ordinateur) */}
      {peutRepondre && deMoi && (
        <BoutonRepondreSurvol onClick={onRepondre} libelle={libelles.repondre} />
      )}

      <div
        className={
          "relative max-w-[85%] rounded-2xl px-3 pb-1.5 pt-2 shadow-sm transition-[background-color,box-shadow] sm:max-w-[70%] " +
          (deMoi ? "rounded-tr-sm bg-blue-50 ring-1 ring-blue-600/20" : "rounded-tl-sm bg-white text-slate-900") +
          (surligne ? " ring-4 ring-amber-300" : "")
        }
        style={{ transform: decalage ? "translateX(" + decalage + "px)" : undefined, transition: decalage ? "none" : "transform 0.2s" }}
      >
        {!deMoi && <p className="mb-0.5 text-xs font-semibold text-blue-700">{libelles.autre}</p>}

        {citation && (
          <button
            type="button"
            onClick={() => onCitation(citation.id)}
            className={
              "mb-1.5 block w-full rounded-lg border-l-4 px-2 py-1 text-left " +
              (citation.auteur === cote ? "border-blue-600 bg-blue-600/5" : "border-slate-400 bg-slate-900/5")
            }
          >
            <span className={"block text-xs font-semibold " + (citation.auteur === cote ? "text-blue-700" : "text-blue-700")}>
              {citation.auteur === cote ? libelles.vous : libelles.autre}
            </span>
            <span className="line-clamp-2 text-xs text-slate-600">{resume(citation, libelles.fichier)}</span>
          </button>
        )}

        {m.pieceJointe && <AffichagePieceJointe piece={m.pieceJointe} />}

        {m.contenu.trim() && <p className="whitespace-pre-wrap break-words text-[15px] leading-snug text-slate-900">{m.contenu}</p>}

        <p className="mt-0.5 flex items-center justify-end gap-1 text-[11px] text-slate-500">
          {heure}
          {deMoi && (
            <span className={m.lu ? "text-sky-500" : "text-slate-400"} aria-label={m.lu ? "Lu" : "Envoye"}>
              <IconeCoches />
            </span>
          )}
        </p>
      </div>

      {peutRepondre && !deMoi && (
        <BoutonRepondreSurvol onClick={onRepondre} libelle={libelles.repondre} />
      )}
    </div>
  );
}

function BoutonRepondreSurvol({ onClick, libelle }: { onClick: () => void; libelle: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={libelle}
      title={libelle}
      className="mx-1 hidden h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/90 text-slate-500 opacity-0 shadow transition hover:text-slate-900 group-hover:opacity-100 focus:opacity-100 sm:flex"
    >
      <IconeRepondre />
    </button>
  );
}

function AffichagePieceJointe({ piece }: { piece: PieceJointe }) {
  const [url, setUrl] = useState<string | null>(null);
  const estImage = piece.type.startsWith("image/");

  useEffect(() => {
    let actif = true;
    if (estImage) lienPieceJointe(piece.chemin).then((u) => actif && setUrl(u));
    return () => {
      actif = false;
    };
  }, [piece.chemin, estImage]);

  async function ouvrir() {
    const lien = await lienPieceJointe(piece.chemin, estImage ? undefined : piece.nom);
    if (lien) window.open(lien, "_blank", "noopener");
  }

  if (estImage) {
    return (
      <button type="button" onClick={ouvrir} className="mb-1 block overflow-hidden rounded-xl bg-slate-200">
        {url ? (
          <img src={url} alt={piece.nom} className="max-h-72 w-full max-w-xs object-cover" />
        ) : (
          <span className="flex h-40 w-60 items-center justify-center text-xs text-slate-500">{piece.nom}</span>
        )}
      </button>
    );
  }

  return (
    <button type="button" onClick={ouvrir} className="mb-1 flex w-full min-w-56 items-center gap-3 rounded-xl bg-black/5 p-2 text-left transition hover:bg-black/10">
      <IconeDocument type={piece.type} nom={piece.nom} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-slate-900">{piece.nom}</span>
        <span className="block text-xs text-slate-500">{tailleLisible(piece.taille)} · {extension(piece.nom).toUpperCase()}</span>
      </span>
      <span className="text-slate-500">
        <IconeTelecharger />
      </span>
    </button>
  );
}

function extension(nom: string): string {
  const morceaux = nom.split(".");
  return morceaux.length > 1 ? morceaux.pop() || "" : "";
}

function IconeDocument({ type, nom }: { type: string; nom: string }) {
  const ext = extension(nom).toLowerCase();
  let couleur = "bg-slate-500";
  if (type === "application/pdf" || ext === "pdf") couleur = "bg-red-500";
  else if (["doc", "docx"].includes(ext)) couleur = "bg-blue-600";
  else if (["xls", "xlsx", "csv"].includes(ext)) couleur = "bg-emerald-600";
  else if (["ppt", "pptx"].includes(ext)) couleur = "bg-orange-500";
  else if (type.startsWith("image/")) couleur = "bg-violet-500";
  return (
    <span className={"flex h-10 w-9 shrink-0 items-center justify-center rounded-md text-[10px] font-bold uppercase text-white " + couleur}>
      {(ext || "doc").slice(0, 4)}
    </span>
  );
}

function IconeSourire() {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path strokeLinecap="round" d="M8.5 14.5s1.3 2 3.5 2 3.5-2 3.5-2" />
      <circle cx="9" cy="10" r="1" fill="currentColor" stroke="none" />
      <circle cx="15" cy="10" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

function IconeTrombone() {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M20 11.5l-7.8 7.8a5 5 0 01-7.1-7.1l8.5-8.5a3.3 3.3 0 014.7 4.7l-8.5 8.5a1.7 1.7 0 01-2.4-2.4l7.8-7.8" />
    </svg>
  );
}

function IconeEnvoyer() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden="true">
      <path d="M3.4 20.4l17.4-7.5a1 1 0 000-1.8L3.4 3.6a1 1 0 00-1.4 1.2L4.3 12l-2.3 7.2a1 1 0 001.4 1.2zM6 13h6v-2H6z" />
    </svg>
  );
}

function IconeRepondre() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M9 14L4 9l5-5M4 9h10.5A5.5 5.5 0 0120 14.5v0a5.5 5.5 0 01-5.5 5.5H11" />
    </svg>
  );
}

function IconeFermer() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
      <path strokeLinecap="round" d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}

function IconeTelecharger() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v11m0 0l-4-4m4 4l4-4M5 19h14" />
    </svg>
  );
}

function IconeCoches() {
  return (
    <svg viewBox="0 0 24 16" className="h-3.5 w-4" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M1 8.5l4 4L13 3.5M9 12.5l1 0L21 3.5" />
    </svg>
  );
}
