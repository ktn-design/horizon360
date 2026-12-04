"use client";

import { useEffect, useMemo, useRef, useState } from "react";

// Grand calendrier colore, utilise partout ou l'on choisit une date :
//   mode "jour"    : une seule date (salle de fete, statistiques...)
//   mode "periode" : arrivee + depart (hotel). Le jour de depart peut etre le jour
//                    d'arrivee d'une autre reservation (on libere la chambre le matin).
// Les dates sont des chaines AAAA-MM-JJ (heure locale), comme dans la base.

export type EtatJour = "libre" | "partiel" | "complet";

interface Proprietes {
  mode: "jour" | "periode";
  debut: string;
  fin?: string;
  onChange: (debut: string, fin: string) => void;
  min?: string;
  max?: string;
  // Etat de chaque jour (nuit pour un hotel). Par defaut : tout est libre.
  etatJour?: (date: string) => EtatJour;
  langue?: "fr" | "en";
  // Nombre de mois affiches cote a cote sur grand ecran (1 sur telephone).
  mois?: 1 | 2;
  libelles?: Partial<typeof LIBELLES_FR>;
}

const LIBELLES_FR = {
  precedent: "Mois precedent",
  suivant: "Mois suivant",
  libre: "Libre",
  partiel: "Partiellement reserve",
  complet: "Complet",
  selection: "Votre choix",
  choisirArrivee: "Choisissez la date d'arrivee",
  choisirDepart: "Choisissez la date de depart",
  choisirJour: "Choisissez une date",
  nuit: "nuit",
  nuits: "nuits",
  effacer: "Effacer",
  indisponible: "Ces dates contiennent une nuit deja reservee.",
};

const LIBELLES_EN: typeof LIBELLES_FR = {
  precedent: "Previous month",
  suivant: "Next month",
  libre: "Available",
  partiel: "Partly booked",
  complet: "Fully booked",
  selection: "Your choice",
  choisirArrivee: "Choose your check-in date",
  choisirDepart: "Choose your check-out date",
  choisirJour: "Choose a date",
  nuit: "night",
  nuits: "nights",
  effacer: "Clear",
  indisponible: "These dates include a night that is already booked.",
};

export function cleDate(d: Date): string {
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}

export function dateDepuisCle(cle: string): Date {
  const [a, m, j] = cle.split("-").map(Number);
  return new Date(a, m - 1, j);
}

export function aujourdhuiCle(): string {
  return cleDate(new Date());
}

function ajouterJours(cle: string, n: number): string {
  const d = dateDepuisCle(cle);
  d.setDate(d.getDate() + n);
  return cleDate(d);
}

export function nombreNuits(debut: string, fin: string): number {
  if (!debut || !fin) return 0;
  return Math.round((dateDepuisCle(fin).getTime() - dateDepuisCle(debut).getTime()) / 86400000);
}

export default function Calendrier({
  mode,
  debut,
  fin = "",
  onChange,
  min,
  max,
  etatJour = () => "libre",
  langue = "fr",
  mois = 2,
  libelles: libellesRecus,
}: Proprietes) {
  const l = { ...(langue === "en" ? LIBELLES_EN : LIBELLES_FR), ...libellesRecus };
  const locale = langue === "en" ? "en-CA" : "fr-CA";
  const depart = debut ? dateDepuisCle(debut) : min ? dateDepuisCle(min) : new Date();
  const [premierMois, setPremierMois] = useState(() => new Date(depart.getFullYear(), depart.getMonth(), 1));
  const [survol, setSurvol] = useState("");
  const [alerte, setAlerte] = useState("");

  const nomsJours = useMemo(() => {
    const f = new Intl.DateTimeFormat(locale, { weekday: "short" });
    // Semaine du lundi au dimanche (5 janvier 2026 = lundi).
    return Array.from({ length: 7 }, (_, i) => f.format(new Date(2026, 0, 5 + i)).replace(".", ""));
  }, [locale]);
  const formatMois = useMemo(() => new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" }), [locale]);
  const formatLong = useMemo(() => new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long", year: "numeric" }), [locale]);

  const moisAffiches = Array.from({ length: mois }, (_, i) => new Date(premierMois.getFullYear(), premierMois.getMonth() + i, 1));
  const peutReculer = !min || premierMois > dateDepuisCle(min.slice(0, 8) + "01");

  function hors(cle: string) {
    return (min && cle < min) || (max && cle > max);
  }

  // Periode : toutes les nuits de [a, b[ doivent etre libres ou partielles.
  function periodeLibre(a: string, b: string) {
    for (let c = a; c < b; c = ajouterJours(c, 1)) {
      if (etatJour(c) === "complet") return false;
    }
    return true;
  }

  function cliquer(cle: string) {
    setAlerte("");
    if (mode === "jour") {
      onChange(cle, cle);
      return;
    }
    // Periode : 1er clic = arrivee, 2e clic = depart (apres l'arrivee).
    if (!debut || fin || cle <= debut) {
      if (etatJour(cle) === "complet") return;
      onChange(cle, "");
      return;
    }
    if (!periodeLibre(debut, cle)) {
      setAlerte(l.indisponible);
      return;
    }
    onChange(debut, cle);
  }

  const finAffichee = mode === "periode" && debut && !fin && survol > debut ? survol : fin;
  const nuits = mode === "periode" ? nombreNuits(debut, fin) : 0;

  let consigne = l.choisirJour;
  if (mode === "periode") consigne = !debut || fin ? l.choisirArrivee : l.choisirDepart;

  return (
    <div className="overflow-hidden rounded-2xl bg-white text-slate-900 shadow-lg ring-1 ring-indigo-100">
      <div className="flex items-center justify-between gap-2 bg-gradient-to-r from-indigo-600 via-blue-600 to-sky-500 px-3 py-3 text-white">
        <BoutonNav libelle={l.precedent} disabled={!peutReculer} onClick={() => setPremierMois(new Date(premierMois.getFullYear(), premierMois.getMonth() - 1, 1))}>
          ‹
        </BoutonNav>
        <p className="text-center text-sm font-semibold sm:text-base">{consigne}</p>
        <BoutonNav libelle={l.suivant} onClick={() => setPremierMois(new Date(premierMois.getFullYear(), premierMois.getMonth() + 1, 1))}>
          ›
        </BoutonNav>
      </div>

      <div className={"grid gap-6 p-4 " + (mois === 2 ? "sm:grid-cols-2" : "")}>
        {moisAffiches.map((m, index) => (
          <div key={m.toISOString()} className={index > 0 ? "hidden sm:block" : ""}>
            <p className="mb-3 text-center font-bold capitalize text-indigo-900">{formatMois.format(m)}</p>
            <div className="grid grid-cols-7 gap-1 text-center">
              {nomsJours.map((n) => (
                <span key={n} className="pb-1 text-[11px] font-semibold uppercase text-slate-400">
                  {n}
                </span>
              ))}
              {celluleVides(m).map((i) => (
                <span key={"v" + i} />
              ))}
              {joursDuMois(m).map((cle) => {
                const etat = etatJour(cle);
                const desactive = !!hors(cle) || (etat === "complet" && !(mode === "periode" && debut && !fin && cle > debut));
                const estDebut = cle === debut;
                const estFin = cle === finAffichee && mode === "periode";
                const dansPeriode = mode === "periode" && debut && finAffichee && cle > debut && cle < finAffichee;
                const estAujourdhui = cle === aujourdhuiCle();
                let classe = "relative flex h-11 items-center justify-center rounded-xl text-sm font-medium transition sm:h-12 ";
                if (estDebut || estFin) classe += "bg-gradient-to-br from-indigo-600 to-blue-600 text-white shadow-md ";
                else if (dansPeriode) classe += "bg-indigo-100 text-indigo-900 ";
                else if (desactive) classe += "cursor-not-allowed text-slate-300 ";
                else if (etat === "partiel") classe += "bg-amber-50 text-amber-900 hover:bg-amber-100 ";
                else classe += "text-slate-800 hover:bg-indigo-50 ";
                if (etat === "complet" && !estDebut && !estFin) classe += "line-through ";
                if (estAujourdhui && !estDebut && !estFin) classe += "ring-2 ring-sky-400 ";
                return (
                  <button
                    key={cle}
                    type="button"
                    disabled={desactive}
                    onClick={() => cliquer(cle)}
                    onMouseEnter={() => setSurvol(cle)}
                    onMouseLeave={() => setSurvol("")}
                    aria-pressed={estDebut || estFin}
                    aria-label={formatLong.format(dateDepuisCle(cle)) + (etat !== "libre" ? " — " + (etat === "complet" ? l.complet : l.partiel) : "")}
                    className={classe}
                  >
                    {Number(cle.slice(8))}
                    {etat === "partiel" && !estDebut && !estFin && <span className="absolute bottom-1 h-1.5 w-1.5 rounded-full bg-amber-500" />}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {alerte && <p className="mx-4 mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{alerte}</p>}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50 px-4 py-3">
        <div className="flex flex-wrap gap-3 text-xs text-slate-600">
          <Legende couleur="bg-gradient-to-br from-indigo-600 to-blue-600" texte={l.selection} />
          <Legende couleur="bg-white ring-1 ring-slate-300" texte={l.libre} />
          <Legende couleur="bg-amber-400" texte={l.partiel} />
          <Legende couleur="bg-slate-200" texte={l.complet} barre />
        </div>
        <div className="flex items-center gap-3 text-sm">
          {debut && (
            <span className="font-semibold text-indigo-900">
              {mode === "periode" && fin
                ? formatCourt(debut, locale) + " → " + formatCourt(fin, locale) + " · " + nuits + " " + (nuits > 1 ? l.nuits : l.nuit)
                : formatLong.format(dateDepuisCle(debut))}
            </span>
          )}
          {debut && (
            <button type="button" onClick={() => onChange("", "")} className="rounded-lg px-2 py-1 text-xs text-slate-500 hover:bg-slate-200 hover:text-slate-900">
              {l.effacer}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function formatCourt(cle: string, locale: string) {
  return new Intl.DateTimeFormat(locale, { day: "numeric", month: "short" }).format(dateDepuisCle(cle));
}

function joursDuMois(m: Date): string[] {
  const n = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
  return Array.from({ length: n }, (_, i) => cleDate(new Date(m.getFullYear(), m.getMonth(), i + 1)));
}

// Cases vides avant le 1er du mois (semaine commencant le lundi).
function celluleVides(m: Date): number[] {
  const decalage = (new Date(m.getFullYear(), m.getMonth(), 1).getDay() + 6) % 7;
  return Array.from({ length: decalage }, (_, i) => i);
}

function BoutonNav({ libelle, disabled, onClick, children }: { libelle: string; disabled?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={libelle}
      title={libelle}
      className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-2xl leading-none transition hover:bg-white/30 disabled:opacity-30"
    >
      {children}
    </button>
  );
}

function Legende({ couleur, texte, barre }: { couleur: string; texte: string; barre?: boolean }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={"inline-block h-3 w-3 rounded " + couleur} />
      <span className={barre ? "line-through" : ""}>{texte}</span>
    </span>
  );
}

// Champ de date compact qui ouvre le grand calendrier (admin, filtres...).
export function ChampDate({
  valeur,
  onChange,
  min,
  max,
  langue = "fr",
  placeholder = "Choisir une date",
  className = "",
}: {
  valeur: string;
  onChange: (date: string) => void;
  min?: string;
  max?: string;
  langue?: "fr" | "en";
  placeholder?: string;
  className?: string;
}) {
  const [ouvert, setOuvert] = useState(false);
  const boite = useRef<HTMLDivElement>(null);
  const locale = langue === "en" ? "en-CA" : "fr-CA";

  useEffect(() => {
    if (!ouvert) return;
    function dehors(e: MouseEvent) {
      if (boite.current && !boite.current.contains(e.target as Node)) setOuvert(false);
    }
    function echap(e: KeyboardEvent) {
      if (e.key === "Escape") setOuvert(false);
    }
    document.addEventListener("mousedown", dehors);
    document.addEventListener("keydown", echap);
    return () => {
      document.removeEventListener("mousedown", dehors);
      document.removeEventListener("keydown", echap);
    };
  }, [ouvert]);

  return (
    <div ref={boite} className={"relative " + className}>
      <button type="button" onClick={() => setOuvert((o) => !o)} className="input flex items-center justify-between gap-2 text-left">
        <span className={valeur ? "" : "text-slate-400"}>
          {valeur ? new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", year: "numeric" }).format(dateDepuisCle(valeur)) : placeholder}
        </span>
        <span aria-hidden="true">📅</span>
      </button>
      {ouvert && (
        <div className="absolute left-0 z-30 mt-2 w-[min(22rem,90vw)]">
          <Calendrier
            mode="jour"
            mois={1}
            debut={valeur}
            min={min}
            max={max}
            langue={langue}
            onChange={(d) => {
              if (d) onChange(d);
              setOuvert(false);
            }}
          />
        </div>
      )}
    </div>
  );
}
