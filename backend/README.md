# Backend des demandes de soumission

Le formulaire appelle `POST /api/submissions`. Cette fonction Vercel valide la demande, l’enregistre dans Supabase, puis tente d’envoyer un courriel avec Resend et un SMS avec Twilio. Les clés privées restent dans les variables d’environnement Vercel.

## 1. Créer la table Supabase

Dans Supabase, ouvre **SQL Editor**, colle le contenu de `backend/schema.sql`, puis exécute-le. La table garde les demandes et l’état de chaque notification. La sécurité au niveau des lignes est activée; le navigateur n’a pas d’accès direct à cette table.

## 2. Configurer les services

Crée un projet Supabase, vérifie un domaine d’envoi dans Resend et configure un numéro Twilio autorisé à envoyer des SMS. Les numéros d’essai Twilio ne peuvent envoyer des SMS qu’aux destinataires vérifiés.

Dans **Vercel → Project → Settings → Environment Variables**, ajoute :

| Variable | Valeur |
| --- | --- |
| `SUPABASE_URL` | URL du projet Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | Clé `service_role` Supabase — privée |
| `RESEND_API_KEY` | Clé API Resend — privée |
| `EMAIL_FROM` | Expéditeur vérifié, par exemple `Galextermination <soumissions@ton-domaine.ca>` |
| `NOTIFICATION_EMAIL` | `Galextermination@gmail.com` |
| `TWILIO_ACCOUNT_SID` | SID du compte Twilio — privé |
| `TWILIO_AUTH_TOKEN` | Jeton Twilio — privé |
| `TWILIO_FROM_NUMBER` | Numéro Twilio d’envoi au format international |
| `NOTIFICATION_PHONE` | `+15149724387` |

Ne mets jamais ces clés dans les fichiers du frontend, dans Git ou dans un fichier `.env` déployé. Après avoir configuré les variables, redéploie le projet.

## 3. Déployer sur Vercel

Configure le répertoire racine du projet Vercel sur le dossier contenant `vercel.json`, `api/` et `Front/` (le dossier `yhy2`). Le fichier `vercel.json` installe et construit le frontend dans `Front/`, tout en gardant la fonction API dans `api/`.

## Dépannage du courriel

- Vérifie que `NOTIFICATION_EMAIL` contient bien `Galextermination@gmail.com`, puis redéploie après toute modification des variables Vercel.
- `EMAIL_FROM` doit toujours utiliser une adresse sur un domaine vérifié dans Resend; `NOTIFICATION_EMAIL` est le destinataire, pas l’expéditeur.
- Si la demande est enregistrée, mais que l’alerte échoue, ouvre **Vercel → Project → Logs** et consulte l’invocation de `/api/submissions`. Le journal indique le statut HTTP et, lorsque disponible, l’erreur renvoyée par Resend.
- Les erreurs visibles dans la console du navigateur concernent l’appel API. Les causes du refus Resend sont dans les journaux de fonction Vercel.

## Vérification avant la mise en ligne

Fais une demande test et vérifie :

1. Une ligne apparaît dans `public.submissions`.
2. Le courriel arrive à l’adresse de notification et `reply-to` permet de répondre au client.
3. Le SMS arrive et indique qu’une demande est à consulter dans le courriel.
4. Les colonnes `email_status` et `sms_status` indiquent `sent` ou `failed`.

Les services tiers exigent leurs propres comptes et identifiants. Sans ces variables, l’API refuse les demandes au lieu d’afficher une fausse confirmation.
