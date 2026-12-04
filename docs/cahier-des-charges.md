# Cahier des charges Horizon 360

Demandes du propriétaire du projet, notées au fil de la conversation du 4 décembre 2026.
Chaque bloc indique son état : **En cours**, **A faire** ou **Fait**.

---

## Étape 1 : Espace client et messagerie (Fait : migration 20261204_espace_client.sql à appliquer dans Supabase)

Constat : le compte client est trop basique. Le client ne voit que la liste de ses réservations.

- **Aperçu / rappels** : prochaine réservation avec le nombre de jours restants, demandes encore en attente, nouveaux messages de l'administrateur.
- **Réservations** : séparées entre « à venir » et « passées », avec un bouton « Poser une question » qui ouvre une conversation sur cette réservation.
- **Favoris** : un bouton cœur sur les fiches maison, hôtel et salle pour épingler un bien. Si le client n'est pas connecté, la fenêtre de connexion s'ouvre.
- **Messages** : conversation entre le client et l'administrateur, dans les deux sens, mise à jour en direct.
- **Profil** : nom et téléphone du client.
- **Badge** dans la barre de navigation avec le nombre de messages non lus.
- **Admin > Messages** : liste des conversations des clients, réponse, fermeture. Les anciens messages du formulaire de contact restent dans un onglet à part.

## Étape 1 bis : Messagerie façon WhatsApp et design clair (Fait : migration 20261205_messagerie_pieces_jointes.sql à appliquer)

- Répondre à un message précis : glisser le message vers la droite sur téléphone, ou cliquer sur le bouton « Répondre » sur ordinateur. La citation s'affiche au-dessus de la réponse.
- Emojis, pièces jointes (photos, factures, PDF, documents Word et Excel), dans un stockage privé.
- Design clair : fond blanc, bulles colorées, couleurs mélangées. Le site devient trop sombre partout.
- Champs de saisie toujours lisibles (fond clair et texte foncé). Le bug du texte blanc sur champ blanc est corrigé.

## Étape 1 ter : Refonte visuelle du site (A faire)

- Alterner des sections claires et sombres, avec plus de couleur, sur toutes les pages publiques (pas seulement l'espace client).

## Étape 1 quater : Notifications sur le téléphone et l'ordinateur (A faire)

- Le site demande l'autorisation d'envoyer des notifications (Web Push, avec un service worker). Cela fonctionne sur Android, sur ordinateur, et sur iPhone si le site est ajouté à l'écran d'accueil. L'application Capacitor utilisera des notifications natives (Firebase Cloud Messaging).
- Notifications envoyées :
  - nouveau message de l'équipe ;
  - réservation confirmée ou refusée ;
  - rappel la veille d'une réservation ;
  - **nouvelle maison qui correspond aux critères du client** (ville, budget, type), à partir de recherches enregistrées ou de ses favoris.
- Le client choisit lui-même quelles notifications il reçoit, depuis son profil.

## Étape 2 : Cartes GPS (A faire)

- Carte moderne (MapLibre, vectorielle, bâtiments en 3D, vue satellite) sur les fiches maison, hôtel et salle.
- Bouton « Itinéraire » qui ouvre Google Maps ou l'application GPS du téléphone.
- Admin : placer le point en cliquant sur la carte ou en collant des coordonnées GPS.
- Nouvelles colonnes `latitude` et `longitude` sur `maisons`, `hotels` et `salles`.
- La bibliothèque `maplibre-gl` est déjà installée.

## Étape 3 : Fonds défilants publicitaires sur toutes les pages (A faire)

- Ce n'est **pas** une bannière en haut de l'écran. C'est le **fond** de la page : plusieurs images qui défilent, comme sur la page d'accueil.
- À faire sur chaque page publique (Maisons, Hôtels, Salles, Partenaires, Recherche, Contact, etc.).
- Ces fonds serviront de publicité, par exemple les hôtels qui paient pour apparaître.
- L'admin choisit les images de chaque page dans Paramètres.

## Étape 4 : Page d'accueil (A faire)

- **Carreau « Partenaires »** bien visible, juste au-dessus des trois boutons Maisons / Hôtels / Salles.
- **Avis et commentaires des clients** en dessous des boutons : note sur 5 et texte. Seul un client connecté peut laisser un avis, et l'admin valide avant la publication.

## Étape 5 : Hôtels activables par l'admin principal (A faire)

- Aujourd'hui, la section Hôtels est cachée dans le code (`lib/fonctionnalites.ts`, `HOTELS_VISIBLES`).
- Il faut un interrupteur dans Admin > Paramètres, réservé à l'administrateur principal, pour afficher ou masquer les hôtels sans toucher au code.

## Étape 6 : Double authentification (A faire)

- Code à usage unique (application d'authentification, TOTP) pour les comptes admin, au minimum pour l'admin principal.
- Supabase Auth gère le MFA TOTP de façon native.

## Étape 6 bis : Contrôle par l'admin principal (A faire)

1. **Capacité Supabase** : un tableau réservé à l'admin principal, avec :
   - la taille de la base de données et la place restante ;
   - le stockage des photos et maquettes ;
   - le nombre de comptes utilisateurs ;
   - les limites du forfait (gratuit ou Pro).
   - Lecture côté serveur avec la clé `service_role` et les fonctions Postgres (`pg_database_size`, taille des buckets). Les quotas du forfait sont saisis dans les paramètres. L'API de gestion Supabase pourra être ajoutée plus tard avec un jeton d'accès.
2. **Suppressions soumises à validation** :
   - **Hôtels et chambres** (partenariats) : un admin secondaire ne supprime jamais directement. Il fait une **demande de suppression**, que l'admin principal approuve ou refuse.
   - **Sociétés partenaires, immeubles et appartements** : même règle, validation obligatoire de l'admin principal.
   - **Maisons** : suppression directe autorisée, mais **10 au maximum par jour et par admin**. Au-delà, il faut une demande de validation.
   - Le contrôle se fait **dans la base** (RLS et déclencheur), pas seulement dans l'interface, pour qu'on ne puisse pas le contourner.

## Étape 7 : Visite virtuelle 360 (A faire)

1. **Précision des repères** : un repère posé sur une porte doit rester sur cette porte.
   - Cause probable : le repère est posé en cliquant sur l'image **à plat** (`components/EditeurVisite360.tsx`), puis converti en angle. Si l'image n'est pas exactement au format 2:1, ou si elle est recadrée, le repère se décale dans la vue 360.
   - Correction : placer les repères **directement dans la vue 360**, en cliquant à l'endroit exact dans la visionneuse.
2. **Liens** : repères qui ouvrent un lien (site du vendeur, vidéo, page d'un autre bien).
3. **Fiches objets** : mettre en valeur un objet (table, télévision, etc.). Le client touche le repère et voit une fiche avec photo, marque, provenance et description.
4. **Hologrammes** : images semi-transparentes à effet holographique, placées dans la scène 360 (logo, publicité, mise en valeur).
5. **Mesures** : afficher des cotes dans la scène, par exemple « 3 m » au sol ou « 4 m » de hauteur. L'admin trace une ligne entre deux points et saisit la mesure réelle.
   - Une mesure automatique à partir d'une seule photo 360 n'est pas fiable. Les cotes sont donc saisies par l'admin.
6. **Hologrammes publicitaires et annonces** : placés par l'admin avec un repère, dans les visites des appartements, des immeubles, etc. Image semi-transparente qui flotte, avec un effet de lumière et de balayage. Visible dans le casque VR (Meta Quest) et dans la visite classique.
   - Le mode VR (`lib/visiteVR.ts`) est déjà une scène Three.js / WebXR : on peut y ajouter des plans texturés animés.
7. **Vidéos dans la visite** : courtes vidéos sur un écran flottant ou plaqué sur un mur, lecture en boucle ou au toucher. Dans le casque, il faut viser l'écran avec la manette.
8. **Déplacement A → B dans une même pièce** : flèche au sol, sans étiquette, avec une transition fluide vers un autre point du même salon.
   - Condition : une photo 360 prise à chaque point. On ne peut pas se déplacer à l'intérieur d'une seule photo 360.
