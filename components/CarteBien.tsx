"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef, useState } from "react";
import type { Map as CarteMapLibre } from "maplibre-gl";
import { useLanguage } from "@/lib/LanguageContext";
import { FondCarte, lienGoogleMaps, lienItineraire, positionValide, styleCarte } from "@/lib/cartes";

// Fiche publique (maison, hotel, salle) : carte GPS avec plan, satellite, vue 3D,
// et boutons « Itineraire » / « Ouvrir dans Google Maps ». Rien si le bien n'a pas de position.
export default function CarteBien({ latitude, longitude, titre }: { latitude?: number | null; longitude?: number | null; titre: string }) {
  const { langue } = useLanguage();
  const conteneur = useRef<HTMLDivElement>(null);
  const carte = useRef<CarteMapLibre | null>(null);
  const [fond, setFond] = useState<FondCarte>("plan");
  const [vue3d, setVue3d] = useState(false);
  const ok = positionValide(latitude, longitude);
  const en = langue === "en";

  useEffect(() => {
    if (!ok || !conteneur.current) return;
    let annule = false;
    import("maplibre-gl").then(({ default: maplibregl }) => {
      if (annule || !conteneur.current) return;
      const c = new maplibregl.Map({
        container: conteneur.current,
        style: styleCarte("plan"),
        center: [longitude as number, latitude as number],
        zoom: 15.5,
        attributionControl: { compact: true },
        cooperativeGestures: true,
      });
      c.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "top-right");
      c.addControl(new maplibregl.FullscreenControl(), "top-right");
      c.addControl(new maplibregl.GeolocateControl({ positionOptions: { enableHighAccuracy: true } }), "top-right");
      new maplibregl.Marker({ color: "#dc2626" })
        .setLngLat([longitude as number, latitude as number])
        .setPopup(new maplibregl.Popup({ offset: 25 }).setText(titre))
        .addTo(c);
      carte.current = c;
    });
    return () => {
      annule = true;
      carte.current?.remove();
      carte.current = null;
    };
  }, [ok, latitude, longitude, titre]);

  function changerFond(f: FondCarte) {
    setFond(f);
    carte.current?.setStyle(styleCarte(f));
  }

  function basculer3d() {
    const suivant = !vue3d;
    setVue3d(suivant);
    carte.current?.easeTo({ pitch: suivant ? 60 : 0, bearing: suivant ? -20 : 0, zoom: suivant ? 16.5 : 15.5, duration: 1200 });
  }

  if (!ok) return null;
  const lat = latitude as number;
  const lng = longitude as number;

  return (
    <section className="mt-8 rounded-2xl bg-white p-5 text-slate-900 shadow-sm ring-1 ring-slate-200">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold">📍 {en ? "Location" : "Emplacement"}</h2>
        <div className="flex gap-1 rounded-lg bg-slate-100 p-1 text-sm">
          {(["plan", "satellite"] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => changerFond(f)}
              className={"rounded-md px-3 py-1.5 font-medium " + (fond === f ? "bg-white text-slate-900 shadow" : "text-slate-600 hover:text-slate-900")}
            >
              {f === "plan" ? (en ? "Map" : "Plan") : "Satellite"}
            </button>
          ))}
          <button
            type="button"
            onClick={basculer3d}
            aria-pressed={vue3d}
            className={"rounded-md px-3 py-1.5 font-medium " + (vue3d ? "bg-white text-slate-900 shadow" : "text-slate-600 hover:text-slate-900")}
          >
            3D
          </button>
        </div>
      </div>

      <div ref={conteneur} className="h-80 w-full overflow-hidden rounded-xl bg-slate-100 sm:h-96" aria-label={(en ? "Map: " : "Carte : ") + titre} />

      <div className="mt-3 flex flex-wrap gap-3">
        <a
          href={lienItineraire(lat, lng)}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 font-semibold text-white hover:bg-blue-700"
        >
          🧭 {en ? "Get directions" : "Itinéraire"}
        </a>
        <a
          href={lienGoogleMaps(lat, lng)}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-2 rounded-lg bg-slate-100 px-5 py-2.5 font-semibold text-slate-700 hover:bg-slate-200"
        >
          {en ? "Open in Google Maps" : "Ouvrir dans Google Maps"}
        </a>
      </div>
    </section>
  );
}
