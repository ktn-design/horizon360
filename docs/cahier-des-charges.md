# Cahier des charges Horizon 360

Demandes du propriétaire du projet, regroupées sans doublons et dans l'ordre de réalisation.
Les tâches sont faites une par une. Chaque tâche est mise en ligne dès qu'elle est terminée.
États possibles : **Fait**, **En cours**, **A faire**.

---

## Déjà fait

### A. Espace client et messagerie (Fait)
- Mon espace :
  - aperçu avec les rappels (prochaine réservation, demandes en attente, nouveaux messages) ;
  - réservations à venir et passées ;
  - favoris (bouton cœur sur les fiches) ;
  - messages ;
  - profil.
- Messagerie en direct entre le client et l'admin principal, avec un badge des non-lus. Un client connecté qui écrit depuis la page Contact reçoit la réponse dans son espace.
- Migration : `20261204_espace_client.sql`.

### B. Messagerie façon WhatsApp (Fait)
- Répondre à un message précis : glisser vers la droite sur téléphone, ou bouton au survol sur ordinateur.
- Emojis, pièces jointes (photos, factures, PDF, documents Word et Excel) dans un stockage privé.
- Bulles colorées, date par jour, coches de lecture. Espace client et messagerie admin en thème clair.
- Champs lisibles partout : le bug du texte blanc sur champ blanc est corrigé.
- Migration : `20261205_messagerie_pieces_jointes.sql`.

---

## À faire, dans l'ordre

### 1. Formulaires professionnels (Fait)
- Tous les champs à remplir ont une couleur légèrement différente du fond (teinte douce), avec un contour coloré quand on écrit dedans.
- Étiquettes, cases à cocher et listes déroulantes harmonisées sur tout le site, côté client comme côté admin.

### 2. Grands calendriers pour les dates et les heures (Fait)
- Grand calendrier coloré pour choisir les dates : arrivée et départ pour un hôtel, jour et créneau pour une salle. Les dates déjà prises sont barrées.
- Sélecteur d'heure clair, sans le petit champ par défaut du navigateur.
- Utilisé aussi dans l'admin, partout où une date est demandée.

### 3. Équipements et caractéristiques complets (Fait : migration 20261207_equipements.sql)
Les caractéristiques se cochent dans l'admin, s'affichent sur les fiches et servent de filtres de recherche.
- **Hôtels** : groupe électrogène, piscine, petit-déjeuner, wifi, parking, restaurant, bar, salle de sport, climatisation, eau chaude, sécurité 24 h/24, navette aéroport, blanchisserie, salle de conférence, spa, accès handicapé, animaux acceptés, etc.
- **Maisons** : groupe électrogène, forage ou citerne d'eau, eau courante, électricité, panneaux solaires, gardiennage, clôture, cuisine équipée, meublée, climatisation, parking, jardin, piscine, etc.
- **Salles de fête** :
  - **nourriture** : incluse, en option, ou à apporter ;
  - **boissons** : offertes par la maison, en option, ou à apporter ;
  - groupe électrogène, sonorisation, éclairage, décoration, tables et chaises, cuisine, parking, climatisation, etc.

### 4. Refonte visuelle et thèmes (Fait : migration 20261208_themes.sql)
- Pages claires et sobres, sans multicolore. Cartes blanches, une seule couleur d'accent : celle du thème.
- **Thèmes choisis par l'admin principal** dans Admin > Paramètres : Clair, Gris, Sombre, Bleu nuit, Bleu ciel, Rouge, Noël (nuit verte, neige et sapin animé), Indépendance RDC (drapeau qui flotte, confettis bleu, rouge et jaune), Fête / Or. Un clic = aperçu pour l'admin seulement ; « Enregistrer ce thème » = visible par tous. Ils changent le fond, le menu, le pied de page et les boutons de tout le site.
- Pour ajouter un thème : `lib/themes.ts` + un bloc `[data-theme]` dans `app/globals.css`.

### 5. Fonds défilants publicitaires sur toutes les pages (Fait)
- Ce n'est **pas** une bannière : c'est le **fond** de la page, avec plusieurs images qui défilent, comme sur la page d'accueil.
- Sur chaque page publique : Maisons, Hôtels, Salles, Partenaires, Recherche, Contact, etc.
- Ces fonds serviront de publicité, par exemple pour les hôtels qui paient. L'admin choisit les images de chaque page dans Paramètres.
- Réalisé : Admin > Paramètres > « Fonds des pages (publicité) ». Images par page (accueil, listes, partenaires, recherche, contact, fiches), avec texte et lien facultatifs. Une étiquette « Publicité » cliquable s'affiche en bas à gauche.

### 6. Page d'accueil : Immeubles et appartements, avis clients (Fait)
- **Carreau « Partenaires »** bien visible, au-dessus des trois boutons Maisons / Hôtels / Salles.
- **Avis et commentaires des clients** sous les boutons : note sur 5 et texte. Seul un client connecté peut laisser un avis, et l'admin valide avant la publication.

- Réalisé :
  - petit carreau doré « Immeubles et appartements » (« Buildings & apartments ») dans le coin au-dessus des grands boutons ;
  - section « Avis de nos clients » sous l'accueil : un avis par compte client, modifiable ;
  - modération dans Admin > Avis clients : publier, refuser ou supprimer, avec une réponse publique possible ;
  - tout est en français et en anglais.

### 7. Hôtels activables par l'admin principal (Fait)
- Interrupteur dans Admin > Paramètres, réservé à l'admin principal, pour afficher ou masquer la section Hôtels sans toucher au code.
- Réalisé : colonne `parametres_site.hotels_visibles`. Le menu, l'accueil, le pied de page et la recherche suivent l'interrupteur, et l'accès aux pages /hotels et /chambres est filtré par proxy.ts.

### 8. Cartes GPS (Fait)
- Carte moderne (MapLibre, bâtiments en 3D, vue satellite) sur les fiches maison, hôtel et salle, avec un bouton « Itinéraire » vers Google Maps ou le GPS du téléphone.
- Admin : placer le point en cliquant sur la carte ou en collant des coordonnées.
- Colonnes `latitude` et `longitude`. La bibliothèque `maplibre-gl` est déjà installée.
- Réalisé :
  - fiches publiques : carte Plan, Satellite ou 3D, avec les boutons Itinéraire et Google Maps, en français et en anglais ;
  - admin : clic sur la carte, point déplaçable, recherche d'adresse, « Ma position », coller des coordonnées ou un lien Google Maps ;
  - fonds de carte : OpenFreeMap pour le plan, Esri pour le satellite.

### 9. Notifications sur le téléphone et l'ordinateur (Fait, sauf rappel la veille et application Android)
- Le site demande l'autorisation d'envoyer des notifications (Web Push). L'application Android utilisera les notifications natives (Firebase).
- Notifications envoyées :
  - nouveau message ;
  - réservation confirmée ou refusée ;
  - rappel la veille d'une réservation ;
  - **nouvelle maison qui correspond aux critères du client**.
- Réalisé (Web Push) :
  - bouton 🔔 dans le menu : préférences par type de bien et par ville, invitation discrète après 25 s, en français et en anglais ;
  - notifications envoyées : nouveau bien publié (selon les préférences), nouveau message (au client ou à l'admin principal), nouvelle réservation (à l'admin principal), réservation confirmée ou refusée (au client, selon son email).
- Admin > Notifications : envoi d'annonces ou de publicités, ciblées par type de bien et par ville, avec image, lien, version anglaise, envoi de test et statistiques des abonnés.
- Reste à faire :
  - rappel la veille d'une réservation, qui demande une tâche programmée (Vercel Cron) ;
  - notifications natives dans l'application Android (Firebase).
- Le client choisit ses notifications dans son profil.

### 10. Sécurité : double authentification (Fait)
- Code à usage unique (TOTP) pour les comptes admin, au minimum pour l'admin principal.
- Protéger la route `/api/envoyer-email` : aujourd'hui, n'importe qui peut l'utiliser pour envoyer un email au nom de contact@hrz360.com.
- Réalisé :
  - vérification en deux étapes TOTP de Supabase : activation dans Admin > Mon compte et sécurité (QR code), code demandé à la connexion, rappel sur le tableau de bord ;
  - la règle est imposée dans la base (`double_auth_ok()` dans `est_admin_principal`, `a_permission` et `mon_profil_admin`) ;
  - `/api/envoyer-email` est réservée aux administrateurs, `/api/confirmer-reservation` à l'admin principal, et cette dernière passe par la clé serveur ;
  - les routes IA sont limitées à 30 appels par 10 minutes et par adresse IP.

### 11. Contrôle par l'admin principal (Fait)
- **Capacité Supabase** : taille de la base, stockage, nombre de comptes, limites du forfait.
- **Suppressions soumises à validation**, contrôlées dans la base :
  - **hôtels, chambres, sociétés partenaires, immeubles et appartements** : un admin secondaire fait une demande, que l'admin principal approuve ou refuse ;
  - **maisons** : suppression directe, mais **10 au maximum par jour et par admin**. Au-delà, il faut une validation.
- Réalisé :
  - page Admin > Contrôle : jauges base, stockage et comptes selon le forfait, détail par espace et par table, demandes de suppression à approuver ou refuser avec un message ;
  - règles imposées dans la base (`20261215_controle_principal.sql`) : politiques de suppression, déclencheur des 10 maisons par 24 h, table `demandes_suppression`, fonction `capacite_site()`.

### 12. Visite virtuelle 360 et casque VR (Fait)
1. **Précision des repères** : un repère posé sur une porte doit rester sur cette porte. On placera les repères directement dans la vue 360, au lieu de l'image à plat (`components/EditeurVisite360.tsx`).
2. **Repères-liens** : vers un site, une vidéo ou un autre bien.
3. **Fiches objets** : table, télévision, etc., avec photo, marque, provenance et description.
4. **Hologrammes** : images publicitaires ou annonces semi-transparentes, qui flottent avec un effet lumineux. L'admin les place avec un repère. Visibles dans le casque (Meta Quest) et dans la visite classique.
5. **Vidéos dans la visite** : écran flottant ou plaqué sur un mur.
6. **Déplacement A → B dans une même pièce** : flèche au sol, avec une photo 360 prise à chaque point.
7. **Mesures** : cotes affichées dans la scène (« 3 m » au sol, « 4 m » de hauteur), saisies par l'admin.
- Réalisé :
  - éditeur avec la vue 360 elle-même (`components/EditeurVisite360.tsx`) : 8 outils, clic direct dans la vue, déplacement et modification des repères ;
  - apparence commune des repères dans `lib/marqueurs360.ts` ; visite (`components/VisiteVirtuelle.tsx`) et casque (`lib/visiteVR.ts`) ; textes en français et en anglais ;
  - les repères sont enregistrés dans la colonne `panoramas` ; les vidéos dans l'espace `videos` (`20261216_videos_visites.sql`) ;
  - dans le casque, les liens vers d'autres sites ne s'ouvrent pas.

## Nouvelles idées (validées le 4 décembre 2026)

### 13. Le visiteur garde le contrôle (Fait)
- Un **✕** sur chaque vidéo et chaque hologramme, pour le fermer pendant la visite.
- Un bouton **« Masquer vidéos et publicités »** en haut de la visite.
- Un style **« vidéo hologramme »** au choix de l'admin : semi-transparente, avec un halo, qui flotte.

### 14. Partage d'une vue précise (Fait)
- Bouton « Partager cette vue » : un lien qui ouvre la visite dans la même pièce et dans la même direction (WhatsApp, copie du lien).

### 15. Mètre du visiteur (Fait, sauf dans le casque)
- Dans les photos 360 : le visiteur pose 2 points au sol et la distance est estimée (« ≈ 3,2 m ») à partir de la hauteur de l'appareil photo, réglable par l'admin pour chaque photo (1,60 m par défaut).
- Dans les maquettes 3D : la distance mesurée est exacte, entre deux points lumineux.
- Dans le casque, à l'intérieur d'un projet 3D : quand le fichier de l'architecte sera disponible.
- Attention : la mesure 3D n'est juste que si le fichier est exporté en mètres (à demander à l'architecte).

### 13 bis. Vidéos YouTube et liens vidéo directs (Fait)
- Outil « Vidéo YouTube » : un rectangle posé par ses 4 coins (écran de télévision, mur...), qui affiche l'image de la vidéo. Au clic, la vidéo YouTube (ou Vimeo) se lance. Plusieurs liens possibles, avec des flèches ◀ ▶.
- Rien ne pèse sur le site ni sur Supabase. Dans le casque VR, YouTube ne peut pas jouer : l'image s'affiche avec « à regarder après la visite ».
- Outil vidéo existant : on peut coller un lien direct vers un fichier .mp4 (Bunny Stream, Cloudflare Stream...) au lieu d'envoyer le fichier. Cette vidéo marche partout, casque compris.
- Le lien direct est **testé automatiquement** dans l'éditeur : « ✓ lisible partout (casque compris) », « ⚠ l'hébergeur bloque l'affichage dans une visite 360 (réglage CORS) » ou « ✗ ce n'est pas un fichier vidéo ». Les liens de partage Dropbox sont convertis en lien de fichier.
- Pose des écrans (vidéo sur un mur, YouTube) : **un clic** pose un rectangle 16/9 ; on **tire les coins** pour l'agrandir et le **rond central** pour le déplacer. Case « coins libres » pour suivre un mur vu de biais. L'ordre des coins n'a plus d'importance (avant, un écran commencé par le bas était invisible).

### 16. Variantes d'une même vue (Fait)
- Jour ou nuit, meublé ou vide, décor mariage ou décor conférence : plusieurs photos d'un même endroit, avec un bouton pour passer de l'une à l'autre.
- Une image retouchée ou générée par IA porte la mention « Image d'illustration ».

### 17. Suivi de chantier en 360 (Fait : migration 20261217_suivi_chantier.sql)
- Pour un immeuble : des étapes datées (fondations, gros œuvre, finitions...), chacune avec ses photos 360 et un commentaire. L'acheteur suit l'avancement depuis l'étranger.

### 18. Visite accompagnée en direct (Fait)
- L'agent ouvre une session et partage un code ou un lien. Le client voit la vue tourner en même temps que l'agent, et ils peuvent s'écrire. Pour la voix, un appel WhatsApp en parallèle.

### 19. Guide IA dans la visite (Fait)
- Un assistant répond aux questions sur le bien (équipements, prix, disponibilité), dans la langue du visiteur.

### 20. Régie publicitaire et statistiques (Fait : migration 20261218_statistiques_visites360.sql)
- Hologrammes et fiches objets avec le nom de l'annonceur et un bouton « Acheter » ou « Voir l'offre ».
- Statistiques des visites : pièces les plus vues, clics sur les objets, les hologrammes et les vidéos, par bien et par annonceur, pour les partenaires.

### 21. Hologramme de la maquette 3D dans le casque (Fait)
- Bouton « Hologramme dans ma pièce » (casque Meta Quest uniquement, pas sur les téléphones) : réalité mixte, la maquette flotte devant le visiteur, à environ 60 cm, sur un anneau bleu (`lib/hologrammeCasque.ts`).
- Commandes : gâchette maintenue sur la maquette pour la tourner dans tous les sens, deux gâchettes pour zoomer (écarter ou rapprocher les mains), bouton latéral pour la déplacer.
- « Effet hologramme » à l'écran (fond transparent, grille bleue) sur tous les appareils.
- Pilotage par un agent : « Présenter dans un casque » (administrateurs) donne un code à 4 chiffres ; le client tape ce code dans son casque (« Suivre un agent ») et son hologramme suit les gestes de l'agent (`lib/pilotageMaquette.ts`).
- Gâchette n'importe où (même quand la maquette est très agrandie), taille maximale 8 m, boutons « Taille de départ » et « Quitter » toujours devant le visiteur.
- Boussole N / E / S / O autour de l'anneau, qui tourne avec la maquette.

### 22. Visite groupée en hologramme (Fait)
- Bouton « Visite groupée » sur la maquette (séparé de la « Visite individuelle ») : créer un groupe (code à 6 caractères, lien, WhatsApp) ou le rejoindre ; 8 personnes au plus (`components/PanneauGroupeHologramme.tsx`, `lib/groupeHologramme.ts`).
- Autour d'une table virtuelle : chaque casque a sa place, voit les autres (tête, mains, rayon, nom) et la maquette bouge pour tout le monde quand quelqu'un la tourne ou la zoome.
- Voix dans le site jusqu'à 5 personnes (WebRTC direct, `lib/voixGroupe.ts`), bouton micro dans le casque ; au-delà, un appel WhatsApp à côté.
- Prochaine mise à jour : bouton du guide « Tous de mon côté » / « Chacun sa place » ; personnalisation des avatars (style homme, femme ou neutre, couleur, initiales sur la tête).

### 23. Parole, « Faire visiter » et guide en vidéo (Fait le 24 décembre 2026)
- Visite groupée : tout le monde écoute ; l'admin donne ou retire la parole (🎤, 5 au plus) ; les autres lèvent la main (✋), à l'écran et dans le casque.
- Tableau de bord : bouton « 🎥 Faire visiter » (page sans formulaire) ; l'aperçu de « Modifier » n'a plus les outils de visite.
- Admins secondaires : ils organisent les visites seulement dans leurs sections ; le principal partout.
- Visite accompagnée : le guide apparaît en vidéo en direct (fond vert effacé) à sa place dans chaque pièce (« Me placer ici »), avec sa voix, à l'écran et dans le casque ; 8 invités au plus.
- Visite en équipe (présentateur filmé + coéquipier à l'ordinateur) : choix de la caméra et du micro ; pièces en bas de l'écran du guide, cadre rouge là où sont les clients ; regard de chaque client (rond, flèche au bord, « voir ce que voit ») ; flèche « Montrer un endroit » (20 s) ; visite verrouillée par défaut (personne ne change de pièce, casques compris), « Tout le monde ici », ou clients libres ; questions à voix haute des clients (écran et casque) ; un client hors de la pièce du guide le voit dans une bulle.
- Plus tard : grande audience (service vidéo payant : LiveKit ou Cloudflare), chaîne Horizon 360 en direct sur YouTube, détourage sans fond vert, places du guide enregistrées dans la base.

## Reste à faire (au 23 décembre 2026)
- Prochaine mise à jour (décidé le 24/12) : page « Nos visites » (FR/EN) avec 3 niveaux — Gratuit (visite 360 libre, maquette 3D), Accompagné (présentation de maquette, visite 360 accompagnée), Premium (visite groupée en hologramme, visite en direct avec présentateur) — et formulaire « Réserver une visite guidée » (type, date, heure) reçu dans l'admin ; prix à fixer par le propriétaire (ou « Sur demande »).
- Rappel la veille d'une réservation (tâche programmée Vercel Cron).
- Notifications natives dans l'application Android (Firebase).
- Mètre dans le casque, à l'intérieur d'un projet 3D.
- Publication de l'application : Play Store (clé de signature, empreintes SHA-1 dans Google Cloud), puis iPhone.
- Paiement en ligne et section Hôtels : réactivés quand un paiement sera disponible en RDC (Equity BCDC).
- Boîte mail contact@hrz360.com : enregistrements MX (Zoho) à ajouter chez Namecheap.
