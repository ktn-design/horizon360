"use client";

import { useEffect } from "react";
import { estErreurChargement, rechargerUneFois } from "@/lib/erreurChargement";

// Dernier filet de securite : erreur dans la mise en page elle-meme (menu, pied de page...).
// Remplace tout le document, donc sans le contexte de langue ni les styles du site.
export default function ErreurGlobale({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
    if (estErreurChargement(error)) rechargerUneFois();
  }, [error]);

  let anglais = false;
  try {
    anglais = typeof window !== "undefined" && localStorage.getItem("horizon_langue") === "en";
  } catch {
    anglais = false;
  }

  return (
    <html lang={anglais ? "en" : "fr"}>
      <body style={{ margin: 0, fontFamily: "system-ui, sans-serif", background: "#f8fafc", color: "#0f172a" }}>
        <main style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
          <div style={{ maxWidth: 420, background: "#fff", color: "#0f172a", borderRadius: 16, padding: 32, textAlign: "center", boxShadow: "0 0 0 1px #e2e8f0" }}>
            <h1 style={{ fontSize: 24, margin: 0 }}>{anglais ? "Oops, something went wrong" : "Oups, un petit souci"}</h1>
            <p style={{ color: "#475569" }}>
              {anglais ? "This page could not be displayed properly. Try again: it usually fixes it." : "Cette page n'a pas pu s'afficher correctement. Réessayez : cela suffit dans la plupart des cas."}
            </p>
            <div style={{ display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap", marginTop: 20 }}>
              <button
                type="button"
                onClick={() => (estErreurChargement(error) ? window.location.reload() : reset())}
                style={{ background: "#0f172a", color: "#fff", border: 0, borderRadius: 8, padding: "10px 20px", fontWeight: 600, cursor: "pointer" }}
              >
                {anglais ? "Try again" : "Réessayer"}
              </button>
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
              <a href="/" style={{ background: "#f1f5f9", color: "#1e293b", borderRadius: 8, padding: "10px 20px", fontWeight: 600, textDecoration: "none" }}>
                {anglais ? "Back to home" : "Retour à l'accueil"}
              </a>
            </div>
          </div>
        </main>
      </body>
    </html>
  );
}
