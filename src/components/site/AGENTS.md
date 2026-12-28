# Écrans du site client

- Catégorie et filtres du catalogue dans l'adresse (`cat`, `t`, `m`, `p`) : le bouton Retour et le retour au même endroit en dépendent.
- Page du panier : route `/panier`, composants `Panier`, `PanierVues`, `ChoixArticle`, état lu par `etatPanier` (serveur) ; prénom, ville et code restent en mémoire le temps de la visite, jamais sur l'appareil.
- Maquettes validées reprises telles quelles dans un fichier CSS par écran (`bulles.css`, `panier.css`, `fiche.css`, `cartes.css`, `bulle-panier.css`, `entete.css`, préfixes `pn-`, `fp-`, `ct-`, `bs-`), importés par `src/styles.css` : les mesures y restent celles de la maquette.
- Fiche produit : ouverte par `p=<référence>` dans l'adresse de `/catalogue`, fermée par un retour dans l'historique : le bouton Retour et la position dans la liste en dépendent.
- Bulles de l'accueil : CSS validé dans `src/components/site/bulles.css` (un seul fichier, importé par `src/styles.css`), composants `Bulle`, `CarrouselPromos`, `Accueil` ; `bulles-moteur.ts` tient la seule boucle de poussière et le seul observateur d'écran, et pose les classes `vue`, `actif`, `leger` sur le DOM : ne pas les gérer par l'état React. Aucune bibliothèque d'animation, ni vidéo ni GIF.
- Bulle du panier : `BullePanier` (maquette validée, un seul composant) sert de rappel dans le catalogue (`RappelCatalogue`) et de bouton de commande dans le panier ; l'accueil n'a aucun rappel en bas ; textes et logo selon l'état dans `src/lib/panier-affichage.ts` (testé), jamais de calcul de prix dans ces fichiers.

- Product photos: `PhotoProduit` defaults to cover; only the missing-delivery block requests contain. Keep each screen’s frame/background; a cart fix never changes catalogue or product-detail rendering. Copies retain proportions.

- Promos du panier : relire la mémoire `feature/promos-panier.md` avant tout changement. Barres indépendantes et stables à l’ajout, cachées seulement si vide/inactive/stock insuffisant/aucune économie possible (ou aucune paire pour quatre paires). Comparer le meilleur prix panier + stock, jamais seulement les articles choisis. Allocation exclusive aux promos gagnées, meilleure remise automatique, répétition autorisée, retrait immédiatement recalculé ; données de base et même moteur serveur/panier/admin. Ne pas modifier prix, stock ou design pour une correction de visibilité.

- Product-detail titles use TitreProduit with natural height and no clamp or clip, so long names cannot be cut. Categories without sizes hide size labels without altering internal stock.

- Category words remain complete at intrinsic width; the filter owns separate space, never overlays them. Adapt spacing before horizontal scrolling, retain at least 14px text and 44px targets, show edge hints only when more content exists, and fully reveal the selection after language/category changes.

- Pack-bubble appearance uses existing `packs.reglages_barre`; the admin editor saves it atomically without updating pack prices. Visibility and visual order never change promotion calculations.
