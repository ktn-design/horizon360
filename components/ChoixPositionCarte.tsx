"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef, useState } from "react";
import type { Map as CarteMapLibre, Marker } from "maplibre-gl";
import { CENTRE_PAR_DEFAUT, FondCarte, lireCoordonnees, positionValide, styleCarte } from "@/lib/cartes";

// Admin (fiches maison, hotel, salle) : placer le bien sur la carte.
// Clic sur la carte, glisser le point, coller des coordonnees ou un lien Google Maps,
// rechercher une adresse, ou « Ma position » (sur place, avec le telephone).
export default function ChoixPositionCarte({
  latitude,
  longitude,
  onChange,
  adresseSuggeree,
}: {
  latitude?: number | null;
  longitude?: number | null;
  onChange: (lat: number | null, lng: number | null) => void;
  // Ex. « Gombe, Kinshasa, RDC » : pre-remplit la recherche.
  adresseSuggeree?: string;
}) {
  const conteneur = useRef<HTMLDivElement>(null);
  const carte = useRef<CarteMapLibre | null>(null);
  const marqueur = useRef<Marker | null>(null);
  const onChangeRef = useRef(onChange);
  const [fond, setFond] = useState<FondCarte>("plan");
  const [colle, setColle] = useState("");
  const [recherche, setRecherche] = useState("");
  const [message, setMessage] = useState("");
  const [enRecherche, setEnRecherche] = useState(false);
  const ok = positionValide(latitude, longitude);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  // Creation de la carte (une seule fois).
  useEffect(() => {
    if (!conteneur.current) return;
    let annule = false;
    import("maplibre-gl").then(({ default: maplibregl }) => {
      if (annule || !conteneur.current) return;
      const depart = positionValide(latitude, longitude) ? ([longitude, latitude] as [number, number]) : CENTRE_PAR_DEFAUT;
      const c = new maplibregl.Map({
        container: conteneur.current,
        style: styleCarte("plan"),
        center: depart,
        zoom: positionValide(latitude, longitude) ? 16 : 11,
        attributionControl: { compact: true },
      });
      c.addControl(new maplibregl.NavigationControl(), "top-right");
      const m = new maplibregl.Marker({ color: "#dc2626", draggable: true });
      m.on("dragend", () => {
        const p = m.getLngLat();
        onChangeRef.current(arrondi(p.lat), arrondi(p.lng));
      });
      if (positionValide(latitude, longitude)) m.setLngLat(depart).addTo(c);
      c.on("click", (e) => {
        m.setLngLat(e.lngLat).addTo(c);
        onChangeRef.current(arrondi(e.lngLat.lat), arrondi(e.lngLat.lng));
      });
      carte.current = c;
      marqueur.current = m;
    });
    return () => {
      annule = true;
      carte.current?.remove();
      carte.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Position changee depuis les champs (coller, recherche, ma position).
  useEffect(() => {
    const c = carte.current;
    const m = marqueur.current;
    if (!c || !m) return;
    if (ok) {
      const actuel = m.getLngLat?.();
      if (!actuel || Math.abs(actuel.lat - (latitude as number)) > 1e-7 || Math.abs(actuel.lng - (longitude as number)) > 1e-7) {
        m.setLngLat([longitude as number, latitude as number]).addTo(c);
      }
    } else {
      m.remove();
    }
  }, [ok, latitude, longitude]);

  function placer(lat: number, lng: number, zoom = 17) {
    onChange(arrondi(lat), arrondi(lng));
    carte.current?.flyTo({ center: [lng, lat], zoom });
    setMessage("");
  }

  function appliquerColle() {
    const p = lireCoordonnees(colle);
    if (!p) {
      setMessage("Coordonnées non reconnues. Exemple : -4.3317, 15.3136 ou un lien Google Maps.");
      return;
    }
    placer(p.lat, p.lng);
    setColle("");
  }

  async function chercherAdresse() {
    const q = (recherche || adresseSuggeree || "").trim();
    if (!q) return;
    setEnRecherche(true);
    setMessage("");
    try {
      const r = await fetch("https://nominatim.openstreetmap.org/search?format=json&limit=1&q=" + encodeURIComponent(q), {
        headers: { "Accept-Language": "fr" },
      });
      const resultats = await r.json();
      if (Array.isArray(resultats) && resultats[0]) {
        placer(parseFloat(resultats[0].lat), parseFloat(resultats[0].lon), 16);
        setMessage("Adresse trouvée : vérifiez et ajustez le point en le glissant à l'endroit exact du bâtiment.");
      } else {
        setMessage("Adresse introuvable : essayez avec le quartier et la ville, ou cliquez directement sur la carte.");
      }
    } catch {
      setMessage("Recherche impossible pour le moment : cliquez directement sur la carte.");
    }
    setEnRecherche(false);
  }

  function maPosition() {
    if (!navigator.geolocation) return setMessage("Votre appareil ne donne pas sa position.");
    setMessage("Recherche de votre position...");
    navigator.geolocation.getCurrentPosition(
      (p) => placer(p.coords.latitude, p.coords.longitude, 18),
      () => setMessage("Position refusée ou indisponible. Autorisez la localisation dans le navigateur."),
      { enableHighAccuracy: true, timeout: 15000 }
    );
  }

  function changerFond(f: FondCarte) {
    setFond(f);
    carte.current?.setStyle(styleCarte(f));
  }

  return (
    <section className="space-y-3 rounded-2xl bg-white p-5 text-slate-900 shadow-sm ring-1 ring-slate-200">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-bold">📍 Emplacement sur la carte (GPS)</h2>
        <span className={"text-sm font-medium " + (ok ? "text-emerald-700" : "text-slate-500")}>
          {ok ? "Point placé : " + (latitude as number).toFixed(6) + ", " + (longitude as number).toFixed(6) : "Aucun point : la carte ne s'affichera pas sur la fiche"}
        </span>
      </div>
      <p className="text-sm text-slate-500">Cliquez sur la carte à l&apos;endroit exact du bien, puis glissez le point rouge pour l&apos;ajuster.</p>

      <div className="flex flex-wrap gap-2">
        <input
          value={recherche}
          onChange={(e) => setRecherche(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              chercherAdresse();
            }
          }}
          placeholder={adresseSuggeree ? "Rechercher : " + adresseSuggeree : "Rechercher une adresse, un quartier..."}
          className="input min-w-[14rem] flex-1"
        />
        <button type="button" onClick={chercherAdresse} disabled={enRecherche} className="rounded-lg bg-slate-100 px-4 py-2 font-semibold text-slate-700 hover:bg-slate-200 disabled:opacity-50">
          {enRecherche ? "Recherche..." : "🔎 Rechercher"}
        </button>
        <button type="button" onClick={maPosition} className="rounded-lg bg-slate-100 px-4 py-2 font-semibold text-slate-700 hover:bg-slate-200">
          📱 Ma position
        </button>
      </div>

      <div className="relative">
        <div ref={conteneur} className="h-80 w-full overflow-hidden rounded-xl bg-slate-100" />
        <div className="absolute left-2 top-2 flex gap-1 rounded-lg bg-white/95 p-1 text-sm shadow">
          {(["plan", "satellite"] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => changerFond(f)}
              className={"rounded-md px-3 py-1 font-medium " + (fond === f ? "bg-blue-600 text-white" : "text-slate-700 hover:bg-slate-100")}
            >
              {f === "plan" ? "Plan" : "Satellite"}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <input
          value={colle}
          onChange={(e) => setColle(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              appliquerColle();
            }
          }}
          placeholder="Ou collez des coordonnées / un lien Google Maps"
          className="input min-w-[14rem] flex-1"
        />
        <button type="button" onClick={appliquerColle} className="rounded-lg bg-blue-600 px-4 py-2 font-semibold text-white hover:bg-blue-700">
          Placer
        </button>
        {ok && (
          <button type="button" onClick={() => onChange(null, null)} className="rounded-lg px-4 py-2 font-semibold text-red-700 hover:bg-red-50">
            Retirer le point
          </button>
        )}
      </div>
      {message && <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700 ring-1 ring-slate-200">{message}</p>}
    </section>
  );
}

// ~10 cm de precision : largement suffisant, et des nombres lisibles.
function arrondi(v: number): number {
  return Math.round(v * 1e6) / 1e6;
}
