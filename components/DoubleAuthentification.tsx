"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { synchroniserCookieAdmin } from "@/lib/sessionAdmin";

interface Inscription {
  factorId: string;
  qr: string;
  secret: string;
}

// Admin > Mon compte : activer / desactiver la verification en deux etapes (code a 6
// chiffres d'une application comme Google Authenticator ou Microsoft Authenticator).
export default function DoubleAuthentification() {
  const [active, setActive] = useState<boolean | null>(null);
  const [inscription, setInscription] = useState<Inscription | null>(null);
  const [code, setCode] = useState("");
  const [enCours, setEnCours] = useState(false);
  const [message, setMessage] = useState<{ type: "ok" | "erreur"; texte: string } | null>(null);

  const charger = useCallback(async () => {
    const { data } = await supabase.auth.mfa.listFactors();
    return !!data?.totp.some((f) => f.status === "verified");
  }, []);

  useEffect(() => {
    let vivant = true;
    charger().then((v) => vivant && setActive(v));
    return () => {
      vivant = false;
    };
  }, [charger]);

  async function commencer() {
    setEnCours(true);
    setMessage(null);
    // Une tentative precedente non terminee : on la supprime.
    const { data: liste } = await supabase.auth.mfa.listFactors();
    for (const f of liste?.all || []) {
      if (f.status !== "verified") await supabase.auth.mfa.unenroll({ factorId: f.id });
    }
    const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: "Horizon 360 " + new Date().toISOString().slice(0, 16) });
    if (error || !data) {
      setMessage({ type: "erreur", texte: "Activation impossible : " + (error?.message || "erreur inconnue") });
    } else {
      setInscription({ factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
    }
    setEnCours(false);
  }

  async function confirmer(e: React.FormEvent) {
    e.preventDefault();
    if (!inscription) return;
    setEnCours(true);
    setMessage(null);
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: inscription.factorId, code });
    if (error) {
      setMessage({ type: "erreur", texte: "Code incorrect. Saisissez le code affiché en ce moment dans l'application." });
      setCode("");
      setEnCours(false);
      return;
    }
    // La session est maintenant « validee par code » : on met a jour le cookie du serveur.
    const { data } = await supabase.auth.getSession();
    synchroniserCookieAdmin(data.session);
    setInscription(null);
    setCode("");
    setActive(true);
    setMessage({ type: "ok", texte: "Vérification en deux étapes activée. À chaque connexion, le code de l'application vous sera demandé." });
    setEnCours(false);
  }

  async function desactiver() {
    if (!confirm("Désactiver la vérification en deux étapes ? Votre compte sera moins protégé.")) return;
    setEnCours(true);
    setMessage(null);
    const { data: liste } = await supabase.auth.mfa.listFactors();
    let erreur = "";
    for (const f of liste?.totp || []) {
      const { error } = await supabase.auth.mfa.unenroll({ factorId: f.id });
      if (error) erreur = error.message;
    }
    if (erreur) {
      setMessage({ type: "erreur", texte: "Désactivation impossible : " + erreur + ". Reconnectez-vous avec votre code puis réessayez." });
    } else {
      await supabase.auth.refreshSession();
      const { data } = await supabase.auth.getSession();
      synchroniserCookieAdmin(data.session);
      setActive(false);
      setMessage({ type: "ok", texte: "Vérification en deux étapes désactivée." });
    }
    setEnCours(false);
  }

  return (
    <section className="space-y-4 rounded-2xl bg-white p-6 text-slate-900 shadow-sm ring-1 ring-slate-200">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-xl">
          <h2 className="text-xl font-semibold">🔐 Vérification en deux étapes</h2>
          <p className="mt-1 text-sm text-slate-600">
            En plus du mot de passe, un code à 6 chiffres affiché sur votre téléphone sera demandé à chaque connexion. Même si quelqu&apos;un
            vole votre mot de passe, il ne pourra pas entrer dans l&apos;administration.
          </p>
        </div>
        {active !== null && (
          <span className={"rounded-full px-3 py-1 text-sm font-semibold " + (active ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-900")}>
            {active ? "✓ Activée" : "Désactivée"}
          </span>
        )}
      </div>

      {active === false && !inscription && (
        <button type="button" onClick={commencer} disabled={enCours} className="rounded-lg bg-blue-600 px-5 py-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
          {enCours ? "Préparation..." : "Activer la vérification en deux étapes"}
        </button>
      )}

      {inscription && (
        <form onSubmit={confirmer} className="grid gap-5 rounded-xl bg-slate-50 p-5 ring-1 ring-slate-200 sm:grid-cols-[auto_1fr]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={inscription.qr} alt="QR code à scanner" className="h-48 w-48 rounded-lg bg-white p-2 ring-1 ring-slate-200" />
          <div className="space-y-3 text-sm">
            <ol className="list-decimal space-y-1 pl-5 text-slate-700">
              <li>
                Installez <strong>Google Authenticator</strong> ou <strong>Microsoft Authenticator</strong> sur votre téléphone.
              </li>
              <li>Dans l&apos;application, touchez « + » puis « Scanner un QR code », et scannez le code ci-contre.</li>
              <li>Saisissez ci-dessous le code à 6 chiffres qui s&apos;affiche pour Horizon 360.</li>
            </ol>
            <p className="text-xs text-slate-500">
              Impossible de scanner ? Saisissez cette clé dans l&apos;application : <code className="break-all rounded bg-white px-1 py-0.5 font-mono text-slate-800 ring-1 ring-slate-200">{inscription.secret}</code>
            </p>
            <div className="flex flex-wrap gap-2">
              <input
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/[^0-9]/g, "").slice(0, 6))}
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="123456"
                className="input w-40 text-center text-xl tracking-[0.4em]"
              />
              <button type="submit" disabled={enCours || code.length !== 6} className="rounded-lg bg-blue-600 px-5 py-2 font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
                Confirmer
              </button>
              <button type="button" onClick={() => setInscription(null)} className="rounded-lg px-4 py-2 font-semibold text-slate-600 hover:bg-slate-200">
                Annuler
              </button>
            </div>
          </div>
        </form>
      )}

      {active && (
        <button type="button" onClick={desactiver} disabled={enCours} className="rounded-lg px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-50">
          Désactiver
        </button>
      )}

      {message && (
        <p className={"rounded-lg px-3 py-2 text-sm " + (message.type === "ok" ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700")}>{message.texte}</p>
      )}
      <p className="text-xs text-slate-500">
        Conservez votre téléphone : si vous le perdez, l&apos;administrateur principal (ou le support Supabase pour lui) devra retirer la vérification de votre compte.
      </p>
    </section>
  );
}
