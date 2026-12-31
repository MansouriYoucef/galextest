# Galex Gestion Parasitaire

Site vitrine d'une entreprise de gestion parasitaire de Montréal, avec un formulaire de demande de soumission. Chaque demande est enregistrée dans une base de données, puis signalée à l'entreprise par e-mail.

**État au 31 décembre 2026** : le formulaire et l'e-mail fonctionnent. L'alerte sur téléphone n'est pas encore configurée. La page de confidentialité existe dans le dépôt `Galex`, mais n'est pas encore publiée (voir « Points à traiter »).

## Vue d'ensemble

Le projet a deux moitiés. Le frontend est l'ensemble des pages vues par le visiteur. Le backend est une petite fonction exécutée chez Vercel, seule à connaître les clés secrètes. Le navigateur ne parle jamais directement à la base de données ni aux services d'envoi.

```
Visiteur → formulaire React → POST /api/submissions (Vercel)
                                  ├─ 1. enregistre la demande (Supabase)
                                  ├─ 2. envoie l'e-mail (Resend)
                                  ├─ 3. envoie l'alerte téléphone (Telegram ou Twilio)
                                  └─ 4. note le résultat des envois (Supabase)
```

## Langages et technologies

Le site est écrit en **JavaScript** et **JSX** pour les pages, en **CSS** pour la mise en forme, en **HTML** pour la page d'entrée et en **SQL** pour la base. Il utilise **React 19** pour construire l'interface et **Vite 8** pour le développement et la compilation. **Oxlint** vérifie la qualité du code. Le backend tourne sur **Node.js** sans bibliothèque externe : il appelle les services avec `fetch`. La version de Node requise en local est 20.19 ou plus sur la branche 20, ou 22.12 et plus.

## Organisation des dépôts

Le code est réparti dans deux dépôts GitHub. `galextest` est celui que Vercel déploie : il contient l'API, le backend et la configuration. `Galex` contient le frontend et il est inclus dans le premier sous le nom `Front`, sous forme de **sous-module Git**. Un sous-module pointe vers un commit précis : pousser du code dans `Galex` ne met donc pas le site à jour tant que ce pointeur n'a pas été avancé dans `galextest`.

```
galextest/
├── api/submissions.js        point d'entrée de l'API
├── backend/
│   ├── submissions.cjs       validation, base de données, envois
│   ├── schema.sql            table des demandes
│   └── README.md             notes de configuration
├── vercel.json               installation et build
└── Front/                    sous-module → dépôt Galex
    ├── index.html
    └── src/
        ├── main.jsx, App.jsx
        ├── pages/            une page par fichier
        ├── components/       SiteChrome.jsx, ContactForm.jsx
        ├── data/siteContent.js
        ├── assets/           logo et photos
        └── App.css, index.css
```

## Démarrage et navigation

`index.html` est la page unique chargée par le navigateur ; elle définit le titre, la description et lance `main.jsx`, qui affiche le composant `App`. `App.jsx` fait office de routeur maison : il lit l'adresse (`window.location.pathname`) et choisit la page à afficher, sans bibliothèque de routage. Une adresse inconnue affiche l'accueil. Comme les liens sont des liens ordinaires, chaque changement de page recharge le site.

## Les pages

`HomePage` présente l'accroche, les quatre domaines d'intervention, la méthode, un extrait de la FAQ et le formulaire. `ServicesPage` détaille chaque service dans une fenêtre qui peut ouvrir le formulaire avec le service déjà choisi. `MethodPage` explique la démarche en quatre étapes. `AboutPage` présente les engagements de l'entreprise. `FaqPage` permet de filtrer les questions par thème. `ContactPage` réunit le formulaire et les informations utiles à fournir. `PrivacyPage`, à l'adresse `/confidentialite`, décrit l'usage des renseignements recueillis.

## Les composants partagés

`SiteChrome.jsx` regroupe les éléments réutilisés : le bandeau défilant avec le téléphone et l'e-mail, l'en-tête avec son menu mobile, le pied de page, les icônes, les boutons, les titres de section et les cartes de service avec leurs fenêtres de détail. Le composant `PageShell` entoure chaque page avec l'en-tête et le pied de page.

## Le contenu

`data/siteContent.js` contient les services, les questions fréquentes, les étapes de la méthode et l'association des photos. Pour modifier un texte de service ou de FAQ, c'est ce fichier qu'il faut changer. Les autres textes sont écrits directement dans les pages. Les photos sont associées aux services selon leur ordre de tri : ajouter ou renommer une image peut donc décaler les associations.

## Le style

`index.css` charge les polices Google (**DM Sans** pour le texte, **Playfair Display** pour les titres). `App.css` contient les couleurs, déclarées en variables CSS, la mise en page en Flexbox et Grid, et les règles responsives pour tablette et mobile. L'animation du bandeau s'arrête si le visiteur a demandé à réduire les animations.

## Le formulaire

`ContactForm.jsx` demande le nom, le téléphone, l'e-mail, le service et un message facultatif. Le navigateur vérifie les champs obligatoires, puis envoie les données en JSON à `/api/submissions`. Un champ caché, `website`, sert de piège à robots : s'il est rempli, la demande est refusée. Si la demande est enregistrée mais qu'un envoi échoue, le visiteur est invité à appeler l'entreprise.

## L'API

`api/submissions.js` est une fonction serverless Vercel, lancée uniquement à la réception d'une requête. Elle accepte seulement la méthode `POST` : ouvrir son adresse dans un navigateur affiche « Méthode non autorisée », ce qui est normal. Elle répond avec le code 201 en cas de succès, 400 pour des données invalides, 405 pour une mauvaise méthode, 502 si la base échoue et 503 si sa configuration est absente.

## La logique serveur

`backend/submissions.cjs` revalide toutes les données (longueurs, format de l'e-mail et du téléphone), car un contrôle fait dans le navigateur peut être contourné. Il enregistre la demande, lance les deux envois en parallèle, puis écrit leur résultat dans la base. Le texte saisi est échappé avant d'être placé dans l'e-mail HTML. Seule la configuration Supabase est obligatoire : sans e-mail ou téléphone configuré, la demande est tout de même conservée.

## La base de données

**Supabase** (PostgreSQL) contient une seule table, `submissions`, avec les coordonnées du client, le service, le message, la date, un statut de suivi (`new`, `in_progress`, `closed`) et le résultat des envois (`email_status`, `sms_status`). La sécurité par ligne (RLS) est activée sans règle publique, et seul le serveur y accède grâce à la clé secrète. Les demandes se consultent dans **Table Editor**.

## L'e-mail

**Resend** envoie un message à l'entreprise pour chaque demande, avec les coordonnées du client ; « Répondre » écrit directement à ce client. L'expéditeur actuel, `onboarding@resend.dev`, est une adresse de test : elle n'envoie qu'à l'adresse du compte Resend. Pour écrire à d'autres destinataires, il faut acheter un nom de domaine et le vérifier dans Resend.

## L'alerte téléphone

Le code gère deux solutions. Si les deux variables Telegram sont présentes, l'alerte part sur **Telegram**, gratuitement. Sinon, il tente un SMS avec **Twilio**, ce qui demande un compte payant : l'essai gratuit n'accepte que des messages prédéfinis. Tant qu'aucune solution n'est configurée, `sms_status` vaut `failed` et le visiteur voit un avertissement. La colonne `sms_status` sert aussi au résultat Telegram.

## Configuration

Les réglages sont des variables d'environnement dans **Vercel → Environment Variables**. Elles ne doivent jamais être écrites dans le code, puisque les dépôts sont publics. Après une modification, il faut redéployer.

| Variable | Rôle | Obligatoire |
|---|---|---|
| `SUPABASE_URL` | adresse du projet Supabase | oui |
| `SUPABASE_SERVICE_ROLE_KEY` | clé secrète `sb_secret_...` | oui |
| `RESEND_API_KEY` | clé Resend | pour l'e-mail |
| `EMAIL_FROM` | adresse d'expédition | pour l'e-mail |
| `NOTIFICATION_EMAIL` | destinataire des demandes | pour l'e-mail |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | bot et conversation | option Telegram |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` | identifiants Twilio | option SMS |
| `TWILIO_FROM_NUMBER`, `NOTIFICATION_PHONE` | numéros d'envoi et de réception | option SMS |

## Déploiement

**Vercel** publie le site à chaque commit sur la branche `master` de `galextest`. `vercel.json` indique d'installer et de compiler le dossier `Front`, puis de publier `Front/dist`. Il redirige aussi les adresses des pages vers `index.html`, tandis que `/api/submissions` reste traité par la fonction. L'adresse actuelle est https://galextest-g4i9.vercel.app.

## Travailler en local

```bash
git clone --recurse-submodules https://github.com/MansouriYoucef/galextest.git
cd galextest/Front
npm ci
npm run dev       # site en local
npm run lint      # vérification du code
npm run build     # version de production
```

`npm run dev` lance seulement le frontend : le formulaire ne peut pas y joindre l'API. Pour tester l'ensemble, utiliser `vercel dev` depuis la racine `galextest`, avec les variables d'environnement, ou tester sur un déploiement. Le projet n'a pas de tests automatisés.

Pour publier une modification du frontend, pousser dans `Galex`, puis avancer le sous-module :

```bash
cd galextest
git pull
git submodule update --init --remote Front
git add Front
git commit -m "Mise à jour du frontend"
git push
```

## Points à traiter

1. **Publier la page de confidentialité** : le commit qui l'ajoute n'est pas encore pris en compte par le sous-module.
2. **Corriger la durée de conservation avant de la publier** : la page annonce une suppression automatique après 12 mois, mais `schema.sql` et le code de l'API ne contiennent aucune purge. Il faut la mettre en place ou modifier le texte.
3. **Vérifier la mention des SMS** dans cette page selon la solution retenue (Twilio ou Telegram).
4. **Configurer l'alerte téléphone**.
5. **Protéger le formulaire contre les abus** : il n'y a pas de limite du nombre d'envois, seulement le champ piège.
6. **Passer à l'offre Vercel Pro** avant un usage commercial, l'offre Hobby étant réservée à un usage personnel.
7. **Acheter un nom de domaine** pour le site et l'expéditeur des e-mails.
