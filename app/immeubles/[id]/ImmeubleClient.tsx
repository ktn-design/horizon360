"use client";

import Traduit from "@/components/Traduit";
import FondDefilant from "@/components/FondDefilant";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Immeuble, Maison, Societe } from "@/types";
import { useLanguage } from "@/lib/LanguageContext";
import { imageOptimisee } from "@/lib/imageOptimisee";
import LogoSociete from "@/components/LogoSociete";
import VisionneuseMaquette3D from "@/components/VisionneuseMaquette3D";

interface ImmeubleClientProps {
  immeuble: Immeuble;
  societe: Societe | null;
  appartements: Maison[];
}

// Les donnees arrivent deja chargees du serveur (app/immeubles/[id]/page.tsx).
// Maquette 3D : seuls les appartements DISPONIBLES y ont un repere. Un clic sur le repere
// ouvre directement la visite 360 de l'appartement (ou sa fiche s'il n'a pas de visite).
export default function ImmeubleClient({ immeuble, societe, appartements }: ImmeubleClientProps) {
  const { t, langue } = useLanguage();
  const router = useRouter();
  const etapesChantier = [...(immeuble.chantier || [])].sort((a, b) => b.date.localeCompare(a.date));
  const appartementsParId = new Map(appartements.map((a) => [a.id, a]));
  const reperesDisponibles = (immeuble.reperesMaquette || [])
    .filter((r) => appartementsParId.get(r.maisonId)?.statut === "disponible")
    .map((r) => ({ id: r.id, libelle: r.libelle, position: r.position, normal: r.normal, maisonId: r.maisonId }));

  function ouvrirAppartement(repereId: string) {
    const repere = reperesDisponibles.find((r) => r.id === repereId);
    const appart = repere && appartementsParId.get(repere.maisonId);
    if (!appart) return;
    router.push("/maisons/" + appart.id + (appart.visiteVirtuelle ? "/visite" : ""));
  }

  const [photoAccueil, ...autresPhotos] = immeuble.photos;
  const adresse = (immeuble.localisation.quartier ? immeuble.localisation.quartier + ", " : "") + immeuble.localisation.ville + ", " + immeuble.localisation.pays;

  return (
    <main className="relative isolate min-h-screen page-theme px-4 py-10">
      <FondDefilant page="fiches" voile="fort" />
      <div className="mx-auto max-w-6xl">
        <Link href={societe ? "/societes/" + societe.id : "/societes"} className="mb-6 inline-block text-slate-500 hover:text-slate-900">
          ← {societe ? t("retour_societe") : t("societes_retour")}
        </Link>

        <header className="relative mb-10 overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-slate-200 text-slate-900">
          {photoAccueil ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={imageOptimisee(photoAccueil, 1920)} alt={immeuble.nom} className="h-[42vh] min-h-72 w-full object-cover" />
          ) : (
            <div className="h-56 w-full bg-gradient-to-br from-slate-700 to-slate-900" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/95 via-slate-950/30 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 p-6 text-white sm:p-10">
            {societe && (
              <Link href={"/societes/" + societe.id} className="mb-3 inline-flex items-center gap-3 rounded-full bg-slate-900/70 py-1 pl-1 pr-4 backdrop-blur hover:bg-slate-900">
                <LogoSociete nom={societe.nom} logoUrl={societe.logoUrl} taille="petit" />
                <span className="text-sm">
                  {t("immeuble_un_projet_de")} <strong>{societe.nom}</strong>
                </span>
              </Link>
            )}
            <h1 className="text-3xl font-bold sm:text-5xl">{immeuble.nom}</h1>
            <p className="mt-2 text-slate-200">{adresse}</p>
          </div>
        </header>

        {immeuble.description && <p className="mb-10 max-w-4xl text-lg leading-relaxed text-slate-600"><Traduit texte={immeuble.description} /></p>}

        {immeuble.maquette3dUrl && (
          <section className="mb-12">
            <h2 className="mb-2 text-2xl font-semibold">{t("immeuble_maquette")}</h2>
            {reperesDisponibles.length > 0 && <p className="mb-3 text-slate-600">👆 {t("immeuble_maquette_cliquer")}</p>}
            <VisionneuseMaquette3D
              url={immeuble.maquette3dUrl}
              titre={immeuble.nom}
              ouverteDirectement
              hauteur="min(65vh, 600px)"
              reperes={reperesDisponibles}
              onClicRepere={ouvrirAppartement}
              sectionsGuide={["maisons"]}
              visitesDuGroupe={appartements
                .filter((a) => a.visiteVirtuelle)
                .map((a) => ({ nom: a.titre, adresse: "/maisons/" + a.id + "/visite" }))}
            />
          </section>
        )}

        {etapesChantier.length > 0 && (
          <section className="mb-12">
            <h2 className="text-2xl font-semibold">🏗️ {t("chantier_titre")}</h2>
            <p className="mb-5 text-slate-600">{t("chantier_sous_titre")}</p>
            <ol className="relative space-y-5 border-l-2 border-amber-400 pl-6">
              {etapesChantier.map((etape, i) => (
                <li key={etape.id} className="relative">
                  <span className={"absolute -left-[33px] top-5 h-4 w-4 rounded-full ring-4 ring-amber-100 " + (i === 0 ? "bg-amber-500" : "bg-amber-300")} />
                  <div className="flex flex-wrap gap-4 rounded-2xl bg-white p-4 text-slate-900 shadow-sm ring-1 ring-slate-200 sm:p-5">
                    {etape.panoramas[0] && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={imageOptimisee(etape.panoramas[0].url, 640)}
                        alt={etape.titre}
                        loading="lazy"
                        decoding="async"
                        className="h-28 w-48 flex-none rounded-xl object-cover object-center"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        {i === 0 && <span className="mr-2 rounded-full bg-amber-100 px-2 py-0.5 text-amber-900">{t("chantier_derniere")}</span>}
                        {new Date(etape.date + "T12:00:00").toLocaleDateString(langue === "en" ? "en-GB" : "fr-FR", { dateStyle: "long" })}
                      </p>
                      <h3 className="mt-1 text-lg font-semibold text-slate-900"><Traduit texte={etape.titre} /></h3>
                      {etape.avancement !== undefined && (
                        <div className="mt-2 flex items-center gap-3">
                          <div className="h-2.5 max-w-xs flex-1 overflow-hidden rounded-full bg-slate-100">
                            <div className="h-full rounded-full bg-amber-500" style={{ width: etape.avancement + "%" }} />
                          </div>
                          <span className="text-sm font-semibold text-slate-700">
                            {t("chantier_avancement")} {etape.avancement} %
                          </span>
                        </div>
                      )}
                      {etape.commentaire && <p className="mt-2 whitespace-pre-line text-slate-600"><Traduit texte={etape.commentaire} /></p>}
                      {etape.panoramas.length > 0 && (
                        <Link
                          href={"/immeubles/" + immeuble.id + "/chantier/" + etape.id}
                          className="mt-3 inline-block rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700"
                        >
                          {t("chantier_visiter")} →
                        </Link>
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          </section>
        )}

        {autresPhotos.length > 0 && (
          <section className="mb-12">
            <h2 className="mb-4 text-2xl font-semibold">{t("immeuble_photos")}</h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {autresPhotos.map((photo) => (
                <a key={photo} href={photo} target="_blank" rel="noopener" className="overflow-hidden rounded-xl">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={imageOptimisee(photo, 640)} alt="" loading="lazy" decoding="async" className="aspect-[4/3] w-full object-cover transition hover:scale-105" />
                </a>
              ))}
            </div>
          </section>
        )}

        <section>
          <h2 className="mb-5 text-2xl font-semibold">
            {t("immeuble_appartements")} <span className="text-slate-500">({appartements.length})</span>
          </h2>
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {appartements.map((appart) => (
              <Link
                key={appart.id}
                href={"/maisons/" + appart.id}
                className="group overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm ring-1 ring-slate-200 transition hover:-translate-y-1 hover:border-blue-500/60 text-slate-900"
              >
                <div className="relative aspect-video overflow-hidden bg-slate-100">
                  {appart.photos.length > 0 ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={imageOptimisee(appart.photos[0], 640)} alt={appart.titre} loading="lazy" decoding="async" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
                  ) : (
                    <div className="flex h-full items-center justify-center text-sm text-slate-500">{t("aucune_photo")}</div>
                  )}
                  <div className="absolute left-3 top-3 flex flex-wrap gap-2">
                    {appart.visiteVirtuelle && <span className="rounded-full bg-blue-600 px-3 py-1 text-xs font-semibold text-white">{t("badge_visite_360")}</span>}
                    {appart.maquette3dUrl && <span className="rounded-full bg-purple-600 px-3 py-1 text-xs font-semibold text-white">{t("maquette_badge")}</span>}
                  </div>
                </div>
                <div className="p-5">
                  <h3 className="text-lg font-semibold"><Traduit texte={appart.titre} /></h3>
                  <p className="mt-1 text-lg font-bold text-emerald-600">
                    {appart.prix.toLocaleString("fr-CA")} $
                    {appart.transaction === "location" && " " + t("fiche_mois")}
                  </p>
                  <p className="mt-1 text-sm text-slate-500">
                    {appart.chambres} {t("maisons_ch")} - {appart.sallesDeBain} {t("maisons_sdb")} - {appart.superficie} m2
                  </p>
                </div>
              </Link>
            ))}
          </div>
          {appartements.length === 0 && <p className="text-slate-500">{t("immeuble_aucun_appartement")}</p>}
        </section>
      </div>
    </main>
  );
}
