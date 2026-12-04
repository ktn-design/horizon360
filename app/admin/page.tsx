"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { chargerMonProfilAdmin, synchroniserCookieAdmin } from "@/lib/sessionAdmin";
import ChampMotDePasse from "@/components/ChampMotDePasse";

const MESSAGES_ARRIVEE: Record<string, string> = {
  session: "Veuillez vous connecter pour acceder a l'administration.",
  gele: "Ce compte administrateur est suspendu. Contactez l'administrateur principal.",
  reseau: "Verification de la session impossible (connexion interrompue). Reconnectez-vous.",
};

// Evite qu'un lien "suite=" externe redirige ailleurs que dans /admin.
function destinationApresConnexion(): string {
  const suite = new URLSearchParams(window.location.search).get("suite") || "";
  return suite.startsWith("/admin/") && !suite.startsWith("//") ? suite : "/admin/dashboard";
}

export default function AdminLoginPage() {
  const [email, setEmail] = useState("");
  const [motDePasse, setMotDePasse] = useState("");
  const [erreur, setErreur] = useState("");
  const [info, setInfo] = useState("");
  const [enCours, setEnCours] = useState(false);
  // Etape 2 : code a 6 chiffres (verification en deux etapes activee sur ce compte).
  const [etapeCode, setEtapeCode] = useState(false);
  const [code, setCode] = useState("");

  useEffect(() => {
    const motif = new URLSearchParams(window.location.search).get("erreur");
    if (motif && MESSAGES_ARRIVEE[motif]) setInfo(MESSAGES_ARRIVEE[motif]);

    // Deja connecte avec un compte admin actif : on entre directement.
    async function sessionExistante() {
      if (motif === "gele") return;
      const { data } = await supabase.auth.getSession();
      if (!data.session) return;
      if (await codeNecessaire()) {
        setEtapeCode(true);
        return;
      }
      const profil = await chargerMonProfilAdmin();
      if (profil && profil.actif) {
        synchroniserCookieAdmin(data.session);
        window.location.replace(destinationApresConnexion());
      }
    }
    sessionExistante();
  }, []);

  async function handleConnexion(e: React.FormEvent) {
    e.preventDefault();
    setErreur("");
    setInfo("");
    setEnCours(true);

    const { data, error } = await supabase.auth.signInWithPassword({ email, password: motDePasse });

    if (error || !data.session) {
      // Supabase refuse la connexion d'un compte gele ("banned").
      setErreur(/banned/i.test(error?.message || "") ? MESSAGES_ARRIVEE.gele : "Email ou mot de passe incorrect.");
      setEnCours(false);
      return;
    }

    if (await codeNecessaire()) {
      setEtapeCode(true);
      setEnCours(false);
      return;
    }
    await terminerConnexion();
  }

  // Le compte a active la verification en deux etapes et la session n'est pas encore validee.
  async function codeNecessaire(): Promise<boolean> {
    const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    return !!data && data.nextLevel === "aal2" && data.currentLevel !== "aal2";
  }

  async function validerCode(e: React.FormEvent) {
    e.preventDefault();
    setErreur("");
    setEnCours(true);
    const { data: facteurs } = await supabase.auth.mfa.listFactors();
    const facteur = facteurs?.totp.find((f) => f.status === "verified");
    if (!facteur) {
      setErreur("Aucune application de vérification n'est liée à ce compte.");
      setEnCours(false);
      return;
    }
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: facteur.id, code: code.replace(/\s/g, "") });
    if (error) {
      setErreur("Code incorrect ou expiré. Utilisez le code affiché en ce moment dans votre application.");
      setCode("");
      setEnCours(false);
      return;
    }
    await terminerConnexion();
  }

  async function annulerCode() {
    await supabase.auth.signOut();
    setEtapeCode(false);
    setCode("");
    setErreur("");
  }

  async function terminerConnexion() {
    const profil = await chargerMonProfilAdmin();
    if (!profil) {
      await supabase.auth.signOut();
      setErreur("Ce compte n'a pas acces a l'administration.");
      setEnCours(false);
      return;
    }
    if (!profil.actif) {
      await supabase.auth.signOut();
      setErreur(MESSAGES_ARRIVEE.gele);
      setEnCours(false);
      return;
    }

    // Session a jour (apres le code, le jeton change : niveau de securite renforce).
    const { data: session } = await supabase.auth.getSession();
    synchroniserCookieAdmin(session.session);
    // Rechargement complet : la page suivante passe par la verification serveur.
    window.location.replace(destinationApresConnexion());
  }

  if (etapeCode) {
    return (
      <main className="flex min-h-screen items-center justify-center page-theme px-4">
        <form onSubmit={validerCode} className="w-full max-w-sm rounded-xl bg-white p-8 text-slate-900 shadow-sm ring-1 ring-slate-200">
          <h1 className="mb-2 text-center text-2xl font-bold">Vérification en deux étapes</h1>
          <p className="mb-6 text-center text-sm text-slate-600">
            Ouvrez votre application de vérification (Google Authenticator, Microsoft Authenticator...) et saisissez le code à 6 chiffres
            affiché pour Horizon 360.
          </p>
          <input
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/[^0-9]/g, "").slice(0, 6))}
            inputMode="numeric"
            autoComplete="one-time-code"
            autoFocus
            placeholder="123456"
            className="input mb-4 text-center text-2xl tracking-[0.5em]"
          />
          {erreur && <p className="mb-4 text-sm text-red-600">{erreur}</p>}
          <button type="submit" disabled={enCours || code.length !== 6} className="w-full rounded-lg bg-blue-600 py-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
            {enCours ? "Vérification..." : "Valider"}
          </button>
          <button type="button" onClick={annulerCode} className="mt-3 w-full rounded-lg py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100">
            Annuler et revenir à la connexion
          </button>
        </form>
      </main>
    );
  }

  return (
    <main className="flex min-h-screen items-center justify-center page-theme px-4">
      <form
        onSubmit={handleConnexion}
        className="w-full max-w-sm rounded-xl bg-white shadow-sm ring-1 ring-slate-200 p-8 text-slate-900"
      >
        <h1 className="mb-6 text-center text-2xl font-bold text-slate-900">
          Administration Horizon 360
        </h1>

        {info && <p className="mb-4 rounded-lg bg-slate-100 p-3 text-sm text-slate-700">{info}</p>}

        <label className="mb-2 block text-sm text-slate-600">Email</label>
        <input
          type="email"
          required
          autoComplete="username"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="mb-4 w-full rounded-lg bg-slate-100 px-4 py-3 text-slate-900 outline-none focus:ring-2 focus:ring-blue-500"
        />

        <label className="mb-2 block text-sm text-slate-600">Mot de passe</label>
        <div className="mb-4">
          <ChampMotDePasse
            required
            autoComplete="current-password"
            value={motDePasse}
            onChange={(e) => setMotDePasse(e.target.value)}
            className="w-full rounded-lg bg-slate-100 px-4 py-3 text-slate-900 outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        {erreur && <p className="mb-4 text-sm text-red-600">{erreur}</p>}

        <button
          type="submit"
          disabled={enCours}
          className="w-full rounded-lg bg-blue-600 py-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {enCours ? "Connexion..." : "Se connecter"}
        </button>
      </form>
    </main>
  );
}
