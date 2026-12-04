import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { LanguageProvider } from "@/lib/LanguageContext";
import { AuthProvider } from "@/lib/AuthContext";
import SplashScreen from "@/components/SplashScreen";
import { getReglagesSite } from "@/lib/store";
import { ReglagesSiteProvider } from "@/components/ReglagesSite";
import { themeParId } from "@/lib/themes";
import DecorationsTheme from "@/components/DecorationsTheme";

// Apres une mise a jour du site, le bouton Retour peut reafficher une ancienne copie de la
// page qui demande un fichier de style qui n'existe plus : page « nue », sans mise en forme.
// Dans ce cas, on recharge la page une fois (version a jour). Garde-fou : 20 s entre deux essais.
const SCRIPT_STYLE_MANQUANT = `(function(){
  function verifier(){
    var v = getComputedStyle(document.documentElement).getPropertyValue("--style-charge");
    if (v && v.trim()) return;
    try {
      var t = +sessionStorage.getItem("h360-recharge") || 0;
      if (Date.now() - t < 20000) return;
      sessionStorage.setItem("h360-recharge", String(Date.now()));
    } catch (e) {}
    location.reload();
  }
  window.addEventListener("load", verifier);
  window.addEventListener("pageshow", function(e){ if (e.persisted) verifier(); });
})();`;

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export async function generateMetadata(): Promise<Metadata> {
  const { hotelsVisibles } = await getReglagesSite();
  return {
    title: "Horizon 360",
    description: hotelsVisibles
      ? "Visites virtuelles immersives de maisons, hotels et salles"
      : "Visites virtuelles immersives de maisons et salles de fete",
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Theme choisi par l'administrateur principal (Admin > Parametres). Rafraichi des qu'il
  // est modifie (app/api/revalider vide le cache de tout le site).
  const reglages = await getReglagesSite();
  const theme = themeParId(reglages.theme);
  return (
    <html lang="fr" data-theme={theme.id} className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: SCRIPT_STYLE_MANQUANT }} />
        {/* Ouvre la connexion a Supabase des le debut (connexion, reservations) : evite ~0,5 s plus tard. */}
        {process.env.NEXT_PUBLIC_SUPABASE_URL && (
          <link rel="preconnect" href={process.env.NEXT_PUBLIC_SUPABASE_URL} crossOrigin="" />
        )}
      </head>
      <body className="h-full">
        <SplashScreen />
        <DecorationsTheme />
        <ReglagesSiteProvider hotelsVisibles={reglages.hotelsVisibles}>
          <AuthProvider>
            <LanguageProvider>
              <Navbar />
              {children}
              <Footer />
            </LanguageProvider>
          </AuthProvider>
        </ReglagesSiteProvider>
      </body>
    </html>
  );
}