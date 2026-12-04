// Ecran « Powered by Revival » a la premiere visite de la session.
// Le script masque l'element (sans le retirer, pour ne pas gener React).
// Entierement en CSS + petit script en ligne : il ne depend pas du chargement de React.
// Avant, il etait affiche a CHAQUE chargement jusqu'a ce que le JavaScript soit pret
// (plusieurs secondes d'ecran blanc sur un telephone lent), meme pour les visiteurs qui l'avaient deja vu.
const SCRIPT_SPLASH = `(function(){
  var e = document.getElementById("h360-splash");
  if (!e) return;
  try {
    if (sessionStorage.getItem("horizon360_splash_vu") === "true") { e.style.display = "none"; return; }
    sessionStorage.setItem("horizon360_splash_vu", "true");
  } catch (x) {}
  setTimeout(function(){ e.style.display = "none"; }, 1400);
})();`;

const STYLE_SPLASH = `
#h360-splash{position:fixed;inset:0;z-index:9999;background:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;animation:h360-splash-fin 1.2s ease-out forwards;pointer-events:none}
@keyframes h360-splash-fin{0%,58%{opacity:1}100%{opacity:0;visibility:hidden}}
`;

export default function SplashScreen() {
  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: STYLE_SPLASH }} />
      <div id="h360-splash" aria-hidden="true">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/rev.webp" alt="" width={160} height={157} style={{ width: 160, height: 157, objectFit: "contain" }} />
        <p style={{ marginTop: 16, color: "#dc2626", fontSize: 16, fontWeight: 600, letterSpacing: "0.05em" }}>Powered by Revival</p>
      </div>
      <script dangerouslySetInnerHTML={{ __html: SCRIPT_SPLASH }} />
    </>
  );
}
