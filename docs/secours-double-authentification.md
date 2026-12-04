# Secours : téléphone perdu (vérification en deux étapes)

## Un administrateur secondaire a perdu son téléphone
L'administrateur principal ouvre **Admin > Administrateurs**, puis clique sur **« Retirer la double vérification »** sur la ligne du compte concerné.
L'administrateur se reconnecte avec son mot de passe seul, puis réactive la vérification dans **Mon compte et sécurité**.

## L'administrateur principal a perdu son téléphone
1. Se connecter à **supabase.com**, ouvrir le projet, puis **SQL Editor**. Le compte Supabase n'est pas concerné par la vérification du site.
2. Coller la ligne suivante, en remplaçant l'email par celui du compte administrateur principal, puis cliquer sur **Run** :
   ```sql
   delete from auth.mfa_factors where user_id = (select id from auth.users where email = 'email-de-l-admin@exemple.com');
   ```
3. Se connecter à l'admin avec le mot de passe seul, puis réactiver la vérification avec le nouveau téléphone.

## Prévenir
- Scanner le même QR code sur deux appareils au moment de l'activation.
- Ou noter la clé secrète affichée sous le QR code et la ranger en lieu sûr.
- Activer la sauvegarde dans le cloud de Google Authenticator ou de Microsoft Authenticator.
