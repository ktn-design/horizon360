"use client";

import {
  CATEGORIES,
  CategorieEquipement,
  Equipement,
  OFFRES_RESTAURATION,
  OffreRestauration,
  TypeBien,
  equipementParId,
  equipementsPour,
} from "@/lib/equipements";

function parCategorie(liste: Equipement[]): [CategorieEquipement, Equipement[]][] {
  const groupes = new Map<CategorieEquipement, Equipement[]>();
  for (const e of liste) {
    if (!groupes.has(e.categorie)) groupes.set(e.categorie, []);
    groupes.get(e.categorie)!.push(e);
  }
  return [...groupes.entries()];
}

// ---------------------------------------------------------------------
// Admin : cases a cocher groupees par categorie
// ---------------------------------------------------------------------
export function EditeurEquipements({
  type,
  valeur,
  onChange,
  restauration,
}: {
  type: TypeBien;
  valeur: string[];
  onChange: (ids: string[]) => void;
  // Salles de fete uniquement.
  restauration?: {
    nourriture?: OffreRestauration;
    boissons?: OffreRestauration;
    onChange: (champ: "nourriture" | "boissons", v: OffreRestauration | undefined) => void;
  };
}) {
  const choisis = new Set(valeur);
  function basculer(id: string) {
    const suivant = new Set(choisis);
    if (suivant.has(id)) suivant.delete(id);
    else suivant.add(id);
    onChange([...suivant]);
  }

  return (
    <section className="space-y-5 rounded-2xl bg-white p-5 text-slate-900 shadow-sm ring-1 ring-slate-200">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-bold">Équipements et services</h2>
        <span className="text-sm text-slate-500">{choisis.size} sélectionné(s)</span>
      </div>

      {restauration && (
        <div className="grid gap-4 sm:grid-cols-2">
          {(["nourriture", "boissons"] as const).map((champ) => (
            <div key={champ} className="rounded-xl bg-rose-50 p-4 ring-1 ring-rose-100">
              <p className="mb-2 font-semibold">{champ === "nourriture" ? "🍲 Nourriture" : "🥤 Boissons"}</p>
              <div className="space-y-2">
                {OFFRES_RESTAURATION.map((o) => (
                  <label key={o.id} className="flex cursor-pointer items-center gap-2 text-sm">
                    <input
                      type="radio"
                      name={"restauration-" + champ}
                      checked={restauration[champ] === o.id}
                      onChange={() => restauration.onChange(champ, o.id)}
                    />
                    {o.fr}
                  </label>
                ))}
                <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-500">
                  <input
                    type="radio"
                    name={"restauration-" + champ}
                    checked={!restauration[champ]}
                    onChange={() => restauration.onChange(champ, undefined)}
                  />
                  Non précisé
                </label>
              </div>
            </div>
          ))}
        </div>
      )}

      {parCategorie(equipementsPour(type)).map(([categorie, liste]) => (
        <div key={categorie}>
          <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-700">
            <span className={"inline-block h-2.5 w-2.5 rounded-full bg-gradient-to-br " + CATEGORIES[categorie].couleur} />
            {CATEGORIES[categorie].fr}
          </p>
          <div className="flex flex-wrap gap-2">
            {liste.map((e) => {
              const actif = choisis.has(e.id);
              return (
                <button
                  key={e.id}
                  type="button"
                  onClick={() => basculer(e.id)}
                  aria-pressed={actif}
                  className={
                    "flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium transition " +
                    (actif
                      ? "bg-gradient-to-r text-white shadow " + CATEGORIES[categorie].couleur
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200")
                  }
                >
                  <span aria-hidden="true">{e.icone}</span>
                  {e.fr}
                  {actif && <span aria-hidden="true">✓</span>}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </section>
  );
}

// ---------------------------------------------------------------------
// Fiche publique : liste des equipements avec icones
// ---------------------------------------------------------------------
export function ListeEquipements({
  ids,
  langue,
  titre,
  nourriture,
  boissons,
  libelles,
}: {
  ids?: string[];
  langue: "fr" | "en";
  titre: string;
  nourriture?: OffreRestauration;
  boissons?: OffreRestauration;
  libelles?: { nourriture: string; boissons: string };
}) {
  const liste = (ids || []).map(equipementParId).filter((e): e is Equipement => !!e);
  if (liste.length === 0 && !nourriture && !boissons) return null;

  return (
    <section className="mt-8 rounded-2xl bg-white p-5 text-slate-900 shadow-sm ring-1 ring-slate-200">
      <h2 className="mb-4 text-xl font-bold">{titre}</h2>

      {(nourriture || boissons) && (
        <div className="mb-5 grid gap-3 sm:grid-cols-2">
          {([["nourriture", nourriture, "🍲"], ["boissons", boissons, "🥤"]] as const).map(([champ, offre, icone]) => {
            const o = OFFRES_RESTAURATION.find((x) => x.id === offre);
            if (!o) return null;
            return (
              <div key={champ} className={"rounded-xl p-3 ring-1 " + o.couleur}>
                <p className="text-xs font-semibold uppercase tracking-wide opacity-80">
                  {icone} {champ === "nourriture" ? libelles?.nourriture || "Nourriture" : libelles?.boissons || "Boissons"}
                </p>
                <p className="mt-1 font-semibold">{o[langue]}</p>
              </div>
            );
          })}
        </div>
      )}

      {parCategorie(liste).map(([categorie, elements]) => (
        <div key={categorie} className="mb-4 last:mb-0">
          <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-600">
            <span className={"inline-block h-2.5 w-2.5 rounded-full bg-gradient-to-br " + CATEGORIES[categorie].couleur} />
            {CATEGORIES[categorie][langue]}
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {elements.map((e) => (
              <div key={e.id} className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-sm ring-1 ring-slate-100">
                <span className="text-lg" aria-hidden="true">{e.icone}</span>
                {e[langue]}
              </div>
            ))}
          </div>
        </div>
      ))}
    </section>
  );
}

// ---------------------------------------------------------------------
// Listes publiques : filtre par equipements (seulement ceux presents dans au moins un bien)
// ---------------------------------------------------------------------
export function FiltreEquipements({
  disponibles,
  choisis,
  onChange,
  langue,
  titre,
}: {
  disponibles: string[];
  choisis: string[];
  onChange: (ids: string[]) => void;
  langue: "fr" | "en";
  titre: string;
}) {
  const liste = [...new Set(disponibles)].map(equipementParId).filter((e): e is Equipement => !!e);
  if (liste.length === 0) return null;
  const actifs = new Set(choisis);

  return (
    <div className="w-full">
      <p className="label text-slate-300">{titre}</p>
      <div className="flex flex-wrap gap-2">
        {liste.map((e) => {
          const actif = actifs.has(e.id);
          return (
            <button
              key={e.id}
              type="button"
              aria-pressed={actif}
              onClick={() => onChange(actif ? choisis.filter((x) => x !== e.id) : [...choisis, e.id])}
              className={
                "flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition " +
                (actif ? "bg-gradient-to-r text-white shadow " + CATEGORIES[e.categorie].couleur : "bg-white/90 text-slate-700 hover:bg-white")
              }
            >
              <span aria-hidden="true">{e.icone}</span>
              {e[langue]}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// Un bien correspond si il a TOUS les equipements choisis.
export function correspondEquipements(ids: string[] | undefined, choisis: string[]): boolean {
  if (choisis.length === 0) return true;
  const possede = new Set(ids || []);
  return choisis.every((c) => possede.has(c));
}
