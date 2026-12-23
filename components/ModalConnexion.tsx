"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/lib/AuthContext";
import { useLanguage } from "@/lib/LanguageContext";

interface ModalConnexionProps {
  onFerme: () => void;
}

// Textes de la fenetre, en francais et en anglais (langue choisie sur le site).
const TEXTES = {
  fr: {
    err_identifiants: "Email ou mot de passe incorrect.",
    err_existe: "Un compte existe déjà avec cet email. Connectez-vous.",
    err_non_confirme: "Confirmez d'abord votre adresse email grâce au lien reçu par email.",
    err_mdp_court: "Le mot de passe doit contenir au moins 8 caractères.",
    err_email: "Adresse email invalide.",
    err_tentatives: "Trop de tentatives. Patientez quelques minutes puis réessayez.",
    err_reseau: "Connexion internet interrompue. Vérifiez votre connexion puis réessayez.",
    err_differents: "Les deux mots de passe ne correspondent pas.",
    compte_cree: "Compte créé. Si un email de confirmation vous a été envoyé, cliquez sur le lien qu'il contient, puis connectez-vous.",
    fermer: "Fermer",
    titre_connexion: "Bon retour parmi nous",
    titre_inscription: "Créer votre compte",
    sous_titre_connexion: "Connectez-vous pour réserver et suivre vos réservations.",
    sous_titre_inscription: "Quelques secondes suffisent pour réserver en ligne.",
    onglet_connexion: "Se connecter",
    onglet_inscription: "Créer un compte",
    google_ouverture: "Ouverture de Google...",
    google: "Continuer avec Google",
    ou_email: "ou avec votre email",
    email: "Adresse email",
    email_exemple: "vous@exemple.com",
    mdp: "Mot de passe",
    mdp_min: "8 caractères minimum",
    mdp_votre: "Votre mot de passe",
    mdp_masquer: "Masquer le mot de passe",
    mdp_afficher: "Afficher le mot de passe",
    confirmer: "Confirmer le mot de passe",
    confirmer_exemple: "Saisissez-le à nouveau",
    patientez: "Patientez...",
    creer_mon_compte: "Créer mon compte",
    pas_de_compte: "Pas encore de compte ? ",
    deja_compte: "Vous avez déjà un compte ? ",
  },
  en: {
    err_identifiants: "Incorrect email or password.",
    err_existe: "An account already exists with this email. Please sign in.",
    err_non_confirme: "Please first confirm your email address using the link sent to you.",
    err_mdp_court: "The password must be at least 8 characters long.",
    err_email: "Invalid email address.",
    err_tentatives: "Too many attempts. Wait a few minutes and try again.",
    err_reseau: "Internet connection lost. Check your connection and try again.",
    err_differents: "The two passwords do not match.",
    compte_cree: "Account created. If a confirmation email was sent to you, click the link it contains, then sign in.",
    fermer: "Close",
    titre_connexion: "Welcome back",
    titre_inscription: "Create your account",
    sous_titre_connexion: "Sign in to book and follow your bookings.",
    sous_titre_inscription: "It only takes a few seconds to book online.",
    onglet_connexion: "Sign in",
    onglet_inscription: "Create an account",
    google_ouverture: "Opening Google...",
    google: "Continue with Google",
    ou_email: "or with your email",
    email: "Email address",
    email_exemple: "you@example.com",
    mdp: "Password",
    mdp_min: "At least 8 characters",
    mdp_votre: "Your password",
    mdp_masquer: "Hide password",
    mdp_afficher: "Show password",
    confirmer: "Confirm password",
    confirmer_exemple: "Type it again",
    patientez: "Please wait...",
    creer_mon_compte: "Create my account",
    pas_de_compte: "No account yet? ",
    deja_compte: "Already have an account? ",
  },
};
type Textes = (typeof TEXTES)["fr"];

// Messages Supabase (en anglais) traduits pour le client.
function traduireErreur(message: string, T: Textes): string {
  if (/invalid login credentials/i.test(message)) return T.err_identifiants;
  if (/already registered|already exists/i.test(message)) return T.err_existe;
  if (/email not confirmed/i.test(message)) return T.err_non_confirme;
  if (/password should be at least/i.test(message)) return T.err_mdp_court;
  if (/invalid email|unable to validate email/i.test(message)) return T.err_email;
  if (/rate limit|too many/i.test(message)) return T.err_tentatives;
  if (/fetch|network/i.test(message)) return T.err_reseau;
  return message;
}

export default function ModalConnexion({ onFerme }: ModalConnexionProps) {
  const { user, connexionGoogle, connexionEmail, inscriptionEmail } = useAuth();
  const { langue } = useLanguage();
  const T = TEXTES[langue === "en" ? "en" : "fr"];
  const [mode, setMode] = useState<"connexion" | "inscription">("connexion");
  const [email, setEmail] = useState("");
  const [motDePasse, setMotDePasse] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [voirMotDePasse, setVoirMotDePasse] = useState(false);
  const [erreur, setErreur] = useState("");
  const [info, setInfo] = useState("");
  const [enCours, setEnCours] = useState(false);
  const [enCoursGoogle, setEnCoursGoogle] = useState(false);

  // Connecte (email, ou Google au retour de Chrome dans l'application) : la fenetre se ferme.
  useEffect(() => {
    if (user) onFerme();
  }, [user, onFerme]);

  // Touche Echap pour fermer.
  useEffect(() => {
    function surTouche(e: KeyboardEvent) {
      if (e.key === "Escape") onFerme();
    }
    window.addEventListener("keydown", surTouche);
    return () => window.removeEventListener("keydown", surTouche);
  }, [onFerme]);

  function changerMode(nouveau: "connexion" | "inscription") {
    setMode(nouveau);
    setErreur("");
    setInfo("");
    setConfirmation("");
  }

  async function handleGoogle() {
    setErreur("");
    setEnCoursGoogle(true);
    await connexionGoogle();
    // Sur le site, la page part vers Google ; dans l'application, Chrome s'ouvre par-dessus.
    setTimeout(() => setEnCoursGoogle(false), 4000);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErreur("");
    setInfo("");

    if (mode === "inscription") {
      if (motDePasse.length < 8) return setErreur(T.err_mdp_court);
      if (motDePasse !== confirmation) return setErreur(T.err_differents);
    }

    setEnCours(true);
    const resultat = mode === "connexion" ? await connexionEmail(email, motDePasse) : await inscriptionEmail(email, motDePasse);
    setEnCours(false);

    if (resultat.error) {
      setErreur(traduireErreur(resultat.error, T));
      return;
    }
    // Inscription avec confirmation par email : pas encore de session, on explique quoi faire.
    // (Si la session est ouverte tout de suite, la fenetre se ferme via l'effet ci-dessus.)
    if (mode === "inscription") {
      setInfo(T.compte_cree);
      setMotDePasse("");
      setConfirmation("");
    }
  }

  const occupe = enCours || enCoursGoogle;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/70 px-4 py-6 backdrop-blur-sm"
      onClick={onFerme}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="titre-connexion"
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-md rounded-2xl border border-slate-200 bg-slate-50 p-6 shadow-2xl sm:p-8"
      >
        <button
          onClick={onFerme}
          aria-label={T.fermer}
          className="absolute right-4 top-4 rounded-full p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M18 6 6 18M6 6l12 12" />
          </svg>
        </button>

        <div className="mb-6 text-center">
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-blue-600">Horizon 360</p>
          <h2 id="titre-connexion" className="text-2xl font-bold text-slate-900">
            {mode === "connexion" ? T.titre_connexion : T.titre_inscription}
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            {mode === "connexion" ? T.sous_titre_connexion : T.sous_titre_inscription}
          </p>
        </div>

        <div className="mb-6 grid grid-cols-2 rounded-xl bg-white shadow-sm ring-1 ring-slate-200 p-1 text-sm font-semibold text-slate-900">
          {(["connexion", "inscription"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => changerMode(m)}
              className={(mode === m ? "bg-white text-indigo-700 shadow ring-1 ring-slate-200" : "text-slate-500 hover:text-slate-900") + " rounded-lg py-2 transition"}
            >
              {m === "connexion" ? T.onglet_connexion : T.onglet_inscription}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={handleGoogle}
          disabled={occupe}
          className="flex w-full items-center justify-center gap-3 rounded-xl border border-slate-300 bg-white py-3 font-semibold text-slate-800 transition hover:bg-slate-100 disabled:opacity-60"
        >
          <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
            <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
            <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
            <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
            <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
          </svg>
          {enCoursGoogle ? T.google_ouverture : T.google}
        </button>

        <div className="my-6 flex items-center gap-3">
          <div className="h-px flex-1 bg-slate-100"></div>
          <span className="text-xs uppercase tracking-wider text-slate-500">{T.ou_email}</span>
          <div className="h-px flex-1 bg-slate-100"></div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate={false}>
          <div>
            <label htmlFor="connexion-email" className="mb-1.5 block text-sm font-medium text-slate-600">
              {T.email}
            </label>
            <input
              id="connexion-email"
              required
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder={T.email_exemple}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="input"
            />
          </div>

          <div>
            <label htmlFor="connexion-mdp" className="mb-1.5 block text-sm font-medium text-slate-600">
              {T.mdp}
            </label>
            <div className="relative">
              <input
                id="connexion-mdp"
                required
                type={voirMotDePasse ? "text" : "password"}
                autoComplete={mode === "connexion" ? "current-password" : "new-password"}
                placeholder={mode === "inscription" ? T.mdp_min : T.mdp_votre}
                value={motDePasse}
                onChange={(e) => setMotDePasse(e.target.value)}
                className="input"
                style={{ paddingRight: "3rem" }}
              />
              <button
                type="button"
                onClick={() => setVoirMotDePasse(!voirMotDePasse)}
                aria-label={voirMotDePasse ? T.mdp_masquer : T.mdp_afficher}
                className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-500 hover:text-slate-900"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  {voirMotDePasse ? (
                    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19M1 1l22 22M14.12 14.12a3 3 0 1 1-4.24-4.24" />
                  ) : (
                    <>
                      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                      <circle cx="12" cy="12" r="3" />
                    </>
                  )}
                </svg>
              </button>
            </div>
          </div>

          {mode === "inscription" && (
            <div>
              <label htmlFor="connexion-confirmation" className="mb-1.5 block text-sm font-medium text-slate-600">
                {T.confirmer}
              </label>
              <input
                id="connexion-confirmation"
                required
                type={voirMotDePasse ? "text" : "password"}
                autoComplete="new-password"
                placeholder={T.confirmer_exemple}
                value={confirmation}
                onChange={(e) => setConfirmation(e.target.value)}
                className="input"
              />
            </div>
          )}

          {erreur && (
            <p role="alert" className="rounded-lg border border-red-500/50 bg-red-500/10 px-3 py-2.5 text-sm text-red-700">
              {erreur}
            </p>
          )}
          {info && (
            <p className="rounded-lg border border-emerald-500/50 bg-emerald-500/10 px-3 py-2.5 text-sm text-emerald-700">{info}</p>
          )}

          <button
            type="submit"
            disabled={occupe}
            className="w-full rounded-xl bg-blue-600 py-3 font-semibold text-white transition hover:bg-blue-700 disabled:opacity-60"
          >
            {enCours ? T.patientez : mode === "connexion" ? T.onglet_connexion : T.creer_mon_compte}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-500">
          {mode === "connexion" ? T.pas_de_compte : T.deja_compte}
          <button
            type="button"
            onClick={() => changerMode(mode === "connexion" ? "inscription" : "connexion")}
            className="font-semibold text-blue-600 hover:text-blue-700"
          >
            {mode === "connexion" ? T.onglet_inscription : T.onglet_connexion}
          </button>
        </p>
      </div>
    </div>
  );
}
