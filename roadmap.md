## Trois bugs du 27/12 21:50
- Bug 1 terminé : erreur base 42702 reproduite, ambiguïté corrigée ; nom NL enregistré, relu puis valeurs originales restaurées. Session admin à l’écran indisponible.
- Bug 2 terminé : fonction de nom partagée panier/serveur ; copies localisées pour WhatsApp, confirmation et admin ; anciennes commandes intactes. Aucun essai de commande.
- Bug 3 terminé : hook partagé panier/éditeurs/fenêtres ; focus automatique des champs retiré ; champs téléphone 16px et viewport unique. Pages normales gardées en défilement normal. Essais téléphone réservés au propriétaire.
- Vérifications : compilation OK ; nom NL relu et restauré en base, pas de session administrateur à l’écran disponible ; deux tests automatiques ciblés des noms/limites passent, aucun autre parcours ni capture.
- Deux avertissements préexistants hors demande : compteur interne sans politique et protection des mots de passe compromis désactivée. Rien publié.

## Deux bugs du 27/12 21:24 — terminé
- Catalogue : catégorie transportée avec les données affichées, cascade sans redémarrage sur anciennes données ou filtres.
- Panier : panneau stable avec clavier, code promo dans la zone défilante, aucun focus automatique hors ouverture du code.
- Compilation OK ; aucun test, capture ni navigateur. À vérifier sur les téléphones du propriétaire ; rien publié.

## Catalogue et hydratation du 27/12 — terminé
- Cascade limitée aux cartes et clé catégorie uniquement sur la liste ; rendu des cartes inchangé.
- Première liste préchargée depuis l’accueil après 400 ms, cache partagé de 30 s ; pas de préchargement de toutes les photos.
- Cache serveur restauré avant rendu navigateur ; ancienne préférence de langue reprise dans le cookie sans masquer les avertissements.
- Console accueil/catalogue FR/NL vérifiée : aucune erreur d’hydratation, y compris ancienne préférence NL sans cookie. Compilation OK ; animations et préchargement non testés à l’écran, aucune capture ni suite complète ; rien publié.

## Champs manquants du panier du 27/12 — terminé
- Bouton du bas sans focus automatique : défilement intérieur si nécessaire, tremblement après arrêt et annonce répétée dans la langue du client.
- Champs obligatoires et envoi inchangés ; aucun test, capture, navigateur ou commande lancé à la demande du propriétaire. Rien publier.

## Photos de la fiche du 27/12 — terminé
- Grande photo sans clic ni zoom ; miniatures rondes avec sélection visible ; défilement horizontal natif sans boucle.
- Fiche commune seulement, hauteur et cadrage conservés ; admin, données, catalogue et panier inchangés.
- Aucun test, capture ni navigateur lancé à la demande du propriétaire ; rien publier.

## Renforcement de sécurité du 26/12 20:59
- Marques : lecture serveur vérifiée ; lecture directe fermée aux visiteurs et non-admins.
- En-têtes : configuration Vercel, sans toucher à l’aperçu ; publication interdite.
- Terminés : 103 tests ciblés ; 22 tables contrôlées par API visiteur, 14 fonctions admin réelles refusent le visiteur ; commandes falsifiées recalculées/refusées dans le navigateur sans création ; inscriptions fermées et scripts reçus sans clé service_role.
- Limites : identité non-admin simulée (RLS en base et 14 fonctions en tests), pas de véritable session non-admin ; modifications/suppressions sur sélection vide, aucun test destructif sur vraie ligne ; stockage non-admin évalué par les politiques, pas par une session réelle.
- En-têtes Vercel validés en configuration uniquement ; en ligne, anti-iframe encore absent puisque rien publié. Protection contre mots de passe compromis désactivée, réglage externe inchangé.
- Analyse approfondie démarrée, résultat attendu dans la vue Sécurité ; ne pas attendre ni publier.

## Quatre petites tâches du 26/12 20:44
- WhatsApp : code postal nommé sous Livraison, ligne vide avant les articles.
- Fiche admin : code postal nommé sous le mode livraison, retrait inchangé.
- Réglages : rubrique Boutique pliable, fermée par défaut.
- Confirmation d’ajout : une micro-bulle traduite, sans empilement ni blocage des boutons.
- Modifications terminées ; aucun test exécuté à la demande du propriétaire. Rien publier.

## Admin FR/NL du 26/12 20:05
- Terminé : catégories partagées depuis leurs traductions existantes, textes et erreurs admin FR/NL, formats belges, traductions évaluées à l’affichage et mots longs adaptables.
- Contrôle effectué : recherche des textes dans tous les fichiers admin ; compilation OK. Aucun test ni parcours lancé, aucune donnée modifiée, rien publié.

## Éditeurs Accueil du 26/12 19:50
- Terminé : deux cartes et écrans séparés, retour, langues et Enregistrer ; éditeur du panier réutilisé.
- Terminé : textes, contraste, agencement, brouillon, menu et sauvegarde atomique des réglages existants sans modification des prix/promos.
- Vérifié : écriture et fonction visiteur refusées (42501), 27 tests ciblés et compilation OK.
- Bloqué : texte NL enregistré dans le vrai panier puis restauration ; modification temporaire refusée, aucune donnée de contrôle modifiée. Écrans admin non testés. Rien publié.

## Trois tâches du 26/12 19:47
- Terminé : marque obligatoire toutes catégories, ajout sur place et gestion Marques ; noms synchronisés sans changer les anciennes commandes.
- Terminé : marques avant tailles et nombres dans le filtre existant ; logique tailles conservée.
- Confirmé : banderole sans pause ; ajout/modification/suppression visiteur refusés (42501). Règles ciblées : 24 tests verts. Écrans à tester par le propriétaire ; rien publié.

# Demandes ouvertes

## Affichage fermeture et calques du 26/12 20:39 — terminé
- Rendu client unique et image plein écran ; calques partagés et banderole masquée pendant panier/recherche/filtre, sans changement des calculs.
- Compilation OK ; connexion /admin vue pendant la fermeture. Boutique remise ouverte, images conservées. Aucun autre test exécuté, selon la demande. Rien publié.

## Bloc du haut et badges prix du 26/12 19:43
- Terminés : banderole liée à l’en-tête dans un bloc sticky mesuré, masquage commun, catégories sous la hauteur totale, aucune hauteur de banderole vide ; écrans sans en-tête conservés.
- Badges catalogue seuls : marges réduites de 12 % mobile/PC, texte 13 → 12 px minimum, position et style conservés.
- Aucun test de parcours demandé ; contrôle de compilation seulement. Rien publié.

## Marques et étiquettes du 26/12 17:58
- Terminés : fiche Marque + Modèle, nom partagé, filtre par marque avant pagination, complétion individuelle/groupée et étiquette mobile.
- Compilation OK et écritures visiteur ajouter/modifier/supprimer refusées ; règles ciblées vérifiées. Aucun parcours admin ni test visuel demandé exécuté.

## Banderole du 26/12
- Terminée : banderole fournie, valeurs en base et rubrique Réglages avec aperçu. Aucun test de parcours exécuté, comme demandé ; interface admin connectée à vérifier par le propriétaire.

## Langues : terminé, contrôles restants précisés
- Site FR/NL/EN : gestion unique, logo et rechargement stables ; textes traduits, panier conservé.
- Textes modifiables : trois langues, repli FR, repères et filtres manquants ; sauvegarde des traductions des bulles corrigée.
- Admin FR/NL : choix séparé et persistant, connexion comprise ; libellés et erreurs traduits.
- Vérifiés : 307 tests, connexion NL et recharge, logo/catalogue aux largeurs 320/375/430, admin NL avec site EN, deux articles conservés.
- À vérifier par le propriétaire connecté : affichage et enregistrement réels des quatre onglets. Aucun compte créé. Les commandes de test sont supprimées.

## Demandes du 26/12, 14:19 — terminées
- Barres du panier : rubrique ajoutée, aperçu BarresPromo, réglages/brouillon/confirmation prix/enregistrement réservés à l’admin ; couleur + prix vus dans le vrai panier, puis restaurés. 20 tests ciblés passent. Interface connectée à vérifier par le propriétaire (session indisponible).
- Défilement panier/recherche (fichier du 26/12) : version fournie appliquée, portail, barre Commander hors zone, rebond avec 1 article ; pas de test du défilement, comme demandé.

## Demandes précédentes, hors du travail sur les langues
- Marques dans les produits : terminées le 26/12 17:58 ; validation des propositions à faire par le propriétaire.
- Retrait : finir les villes en texte simple avec surlignage ; ne pas modifier la livraison ni le code postal.
- Défilement panier/recherche : version fournie appliquée, portail body et rebond intérieur ; le propriétaire le teste lui-même.
- Choix continu des quatre paires : vérifier avec quatre articles réellement disponibles, sans modifier les prix ni les promos.

## Contrôles bloqués par l’accès au compte du propriétaire
- Réglages : interface et sauvegarde simulée testées, mais enregistrement réel sous son compte non vérifié. Aucun réglage existant modifié pour les essais.
- Compteur : deux visites simulées, rechargements, expiration et refus d’accès anonyme vérifiés ; affichage dans le panel réellement connecté, exclusion de sa session sur le site et verrouillage physique du téléphone restent à vérifier.
- Vrai iPhone/Android : rendu des photos, tailles et éditeur Accueil ; réception réelle du message WhatsApp.

Ne rien publier ni relier de domaine. Les titres (32 cartes et 32 fiches, quatre largeurs), liens des deux bulles et compteur anonyme ont leurs contrôles terminés ; visites de test supprimées.

## Langue de départ passée au néerlandais — 29/12 11:03
- Terminé : un visiteur sans choix voit d'abord la version néerlandaise ; FR et EN restent des clics dans l'en-tête ; un choix déjà fait garde la langue choisie.
- La langue de départ se lit dans `apparence.langue_depart` (mis à jour en base), secours `LANGUE_DEPART` dans `src/lib/catalogue.ts` ; mêmes secours dans la fiche, le panier, les barres promo et la page racine.
- Vérifié dans un navigateur neuf : `lang` = nl sur l'accueil et le catalogue, cookie `langue=nl`, boutons FR/NL/EN présents, clic sur FR puis rechargement = fr conservé.
- Trois tests en échec hors de ce changement (dont `accueil-envoi-formulaire.test.tsx`) ; rien publié.
