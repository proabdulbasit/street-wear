<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Règles du projet

- Prix en centimes entiers partout (`*_centimes`, totaux de commande) : évite les erreurs d'arrondi.
- Le serveur calcule prix, stock, pack et codes promo ; le navigateur n'envoie que des identifiants et quantités : un visiteur ne peut pas fausser un montant.
- Orders use `commande.functions.ts` and `commande.server.ts`, then one atomic database function: duplicate keys return the saved result; only successful creations enter `compteur_commandes`, with no order identifier or connection field in orders.
- Accès admin = ligne dans `admins`, vérifiée par `interne.est_admin()` dans les règles RLS et par `estAdmin(jeton)` (`src/lib/backend.server.ts`) côté serveur avant d'afficher le panel. Être connecté ne suffit pas, et rien ne permet d'écrire dans `admins` depuis le site.
- Lectures publiques : par le serveur seulement (clé serveur), via `catalogue_public()`, `fiche_publique()`, `articles_publics()` (stock plafonné à 5) et `fermeture_publique()` ; la clé publique ne lit aucune table : un produit caché ou épuisé ne sort jamais du serveur.
- Fonctions d'appui des règles RLS dans le schéma `interne`, non exposé par l'API : aucune fonction de la base ne doit ouvrir un accès que les droits refusent.
- Backend = le projet Supabase du propriétaire ; les pages client n'appellent que le domaine du site (fonctions serveur + `/images/p/<fichier>`).
- Le code du projet n'importe jamais `src/integrations/supabase/*` (sauf `types`) : ces fichiers générés contiennent des mentions de la plateforme. Utiliser `src/lib/backend-panel.ts` (navigateur, panel seulement) et `src/lib/backend.server.ts` (serveur).
- Panel `/admin` : chargé à part (`React.lazy` dans `src/routes/admin.tsx`), code dans `src/components/admin/` ; il lit et écrit directement dans le backend sous RLS (`donnees.ts`). Aucune page client n'importe ce dossier, `backend-panel` ni `photos-envoi`.
- Commandes du panel : lectures sous RLS (`src/components/admin/donnees-commandes.ts`) ; écritures seulement par `src/lib/commandes-admin.functions.ts`, qui vérifie le compte admin puis appelle `commande_statut`, `commande_modifier` ou `commandes_supprimer` (base, réservées au serveur, admin revérifié) ; règles pures et testées dans `src/lib/commandes-admin.ts` : statut et stock changent en une seule opération, à un seul endroit.
- Produits : lectures sous RLS ; stock, fiche, lot et suppression seulement par `src/lib/produits-admin.functions.ts` ; règles dans `src/lib/produits.ts` : la base refuse d'écraser un stock changé.
- Publication (photo, titre, prix) et photos encore utilisées : vérifiées par la base.
- Pas de middleware d'authentification global dans `src/start.ts` ; les fonctions serveur du panel utilisent `jetonAdmin` (`src/lib/admin-jeton.ts`).
- Polices dans `public/polices/` et `@font-face` dans `src/styles.css` : aucun service externe de polices.
- Couleurs du site : variables `--noir`, `--fond`, `--couleur-accent`… dans `src/styles.css`, reprises par les jetons du thème ; une seule couleur d'accent pour tout le site (fiche produit et bulles comprises), jamais de teinte écrite dans un composant.
- Hébergement : Vercel (Nitro, format choisi dans `vite.config.ts` quand la variable `VERCEL` existe) ; aucune fonction propre à Cloudflare ; secrets serveur uniquement dans les variables de l'hébergeur, jamais en `VITE_`. Les photos vont du panel au stockage sans passer par le serveur (limite de 4,5 Mo).
- Photos : espace privé `photos`, la base stocke seulement `<chemin>` ; produit : chemin fini par « n », copies `_480/_960/_1600`, original dans l'espace privé `originaux` ; anciennes et bulles : `_600/_1400` ; `src/lib/photos.ts`, `photos-envoi.ts` (panel). `/images/p/` est réservé à cet espace, les images fixes vont dans `public/images/`.
- Aucun contenu en dur (texte, prix, couleur, taille, ville) : tout se lit dans la base, les valeurs du code ne sont que des secours.
- Code du site neutre : pas de mention de la plateforme dans les fichiers écrits pour ce projet ; les fichiers générés obligatoires restent tels quels et sont signalés au propriétaire.
- Noms de tables, colonnes et fonctions métier en français, comme dans le cahier des charges.
- Pages client : composants dans `src/components/site/`, données par `src/lib/catalogue.functions.ts` (lectures dans `catalogue.server.ts`), règles pures et testées dans `src/lib/catalogue.ts` : filtres, pages et recherche se calculent au même endroit pour le serveur et le navigateur.
- Textes du site client : `t(cle)` de `src/components/site/Site.tsx`, lus dans la table `textes` ; `src/lib/textes-secours.ts` ne sert que si une ligne manque.
- Panier : sur l'appareil (`localStorage`, clé `panier`, `src/components/site/panier-appareil.ts`), règles testées dans `src/lib/panier.ts` ; montant et pack viennent de `resumePanier` (serveur) : un prix modifié sur l'appareil ne change rien.
- Remises : `calculerPanier` / `calculerPacks` (`src/lib/panier.ts`) servent au serveur et à l'estimation du navigateur ; pack, code promo et total ne se calculent nulle part ailleurs.
- Codes promo : vérifiés seulement par `essai_code_promo()` (base, serveur), qui limite les essais ratés ; aucune autre fonction ne dit si un code existe.
- Règles de l'accueil pures et testées dans `src/lib/accueil.ts` (bulles affichées, liens, places des articles), lecture dans `accueil.server.ts` ; l'aperçu du panel réutilise `Bulle`.

- Règles propres aux écrans du site client (bulles, fiche, panier, cartes, adresse du catalogue, photos produit) : `src/components/site/AGENTS.md`.
- Logos, icônes, nom de départ et manifests : `src/lib/marque.ts` + fichiers fournis dans `public/images/` (affichés par `<img>`, jamais collés dans la page) ; le manifest du site est déclaré par chaque page client, celui du panel par `/admin` : une page n'a jamais deux manifests.

- Category packs use `src/lib/promos.ts` for equal server/cart totals.
- Restore public Query data with router dehydrate/hydrate before rendering, so SSR and browser markup match.
