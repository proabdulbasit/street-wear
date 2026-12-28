ALTER TABLE public.categories
  ADD COLUMN pluriel_fr text NOT NULL DEFAULT '' CHECK (char_length(pluriel_fr) <= 40),
  ADD COLUMN pluriel_nl text NOT NULL DEFAULT '' CHECK (char_length(pluriel_nl) <= 40);

UPDATE public.categories SET pluriel_fr = 'paires', pluriel_nl = 'paren' WHERE prefixe = 'CH';
UPDATE public.categories SET pluriel_fr = 'sacs', pluriel_nl = 'tassen' WHERE prefixe = 'SA';
UPDATE public.categories SET pluriel_fr = 'vêtements', pluriel_nl = 'kledingstukken' WHERE prefixe = 'VE';

-- Catalogue public : un produit visible, dans une catégorie active, avec du stock, boutique ouverte.
-- Aucune quantité ne sort : seulement les tailles disponibles et l'indication « Dernière ».
CREATE FUNCTION public.catalogue_public()
RETURNS TABLE (
  rang integer, id uuid, reference text, nom text, categorie_id uuid, modele text,
  prix_centimes integer, photo text, tailles text[], derniere boolean
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT
    (row_number() OVER (ORDER BY p.ordre, c.ordre, p.cree_le DESC, p.id))::integer,
    p.id, p.reference, p.nom, p.categorie_id, NULLIF(btrim(p.modele), ''), p.prix_centimes,
    (SELECT ph.chemin FROM public.produit_photos ph WHERE ph.produit_id = p.id ORDER BY ph.ordre, ph.id LIMIT 1),
    s.tailles,
    s.total <= COALESCE((SELECT a.seuil_derniere FROM public.apparence a LIMIT 1), 1)
  FROM public.produits p
  JOIN public.categories c ON c.id = p.categorie_id AND c.actif
  JOIN LATERAL (
    SELECT array_agg(st.taille ORDER BY array_position(c.tailles, st.taille)) AS tailles,
           sum(st.quantite) AS total
    FROM public.produit_stocks st
    WHERE st.produit_id = p.id AND st.quantite > 0 AND st.taille = ANY (c.tailles)
  ) s ON s.total > 0
  WHERE p.visible AND interne.boutique_est_ouverte()
$$;
REVOKE EXECUTE ON FUNCTION public.catalogue_public() FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.catalogue_public() TO service_role;

INSERT INTO public.textes (cle, page, fr, nl, fr_depart, nl_depart)
SELECT t.cle, 'catalogue', t.fr, t.nl, t.fr, t.nl FROM (VALUES
  ('entete.accueil', 'Retour à l''accueil', 'Terug naar de startpagina'),
  ('entete.langue', 'Changer de langue', 'Taal wijzigen'),
  ('entete.recherche', 'Rechercher', 'Zoeken'),
  ('entete.panier', 'Ton panier', 'Je winkelmandje'),
  ('entete.panier.nombre', 'Ton panier, {n} articles', 'Je winkelmandje, {n} artikelen'),
  ('catalogue.categories', 'Catégories', 'Categorieën'),
  ('catalogue.tout', 'Tout', 'Alles'),
  ('catalogue.filtres', 'Filtres', 'Filters'),
  ('catalogue.derniere', 'Dernière', 'Laatste'),
  ('catalogue.taille_unique', 'Taille unique', 'Eén maat'),
  ('catalogue.vide', 'Rien ici pour le moment. Reviens bientôt.', 'Hier is nog niets te zien. Kom snel terug.'),
  ('catalogue.chargement', 'Chargement…', 'Laden…'),
  ('catalogue.erreur', 'Le catalogue ne s''est pas chargé.', 'De catalogus is niet geladen.'),
  ('catalogue.reessayer', 'Réessayer', 'Opnieuw proberen'),
  ('catalogue.article', 'article', 'artikel'),
  ('catalogue.articles', 'articles', 'artikelen'),
  ('filtres.titre', 'Filtres', 'Filters'),
  ('filtres.pointures', 'Pointures', 'Schoenmaten'),
  ('filtres.tailles', 'Tailles', 'Maten'),
  ('filtres.modeles', 'Modèles', 'Modellen'),
  ('filtres.voir', 'Voir {n} {mot}', 'Bekijk {n} {mot}'),
  ('filtres.aucun', 'Aucun résultat', 'Geen resultaten'),
  ('filtres.effacer', 'Effacer les filtres', 'Filters wissen'),
  ('filtres.fermer', 'Fermer', 'Sluiten'),
  ('filtres.retirer', 'Retirer le filtre {nom}', 'Filter {nom} verwijderen'),
  ('filtres.sans_resultat', 'Aucun produit ne correspond à tes filtres.', 'Geen enkel product past bij je filters.'),
  ('recherche.titre', 'Recherche', 'Zoeken'),
  ('recherche.champ', 'Nom, modèle ou référence', 'Naam, model of referentie'),
  ('recherche.invite', 'Tape un nom, un modèle ou une référence.', 'Typ een naam, een model of een referentie.'),
  ('recherche.aucun', 'Aucun résultat pour « {q} ».', 'Geen resultaten voor « {q} ».'),
  ('recherche.effacer', 'Effacer la recherche', 'Zoekopdracht wissen'),
  ('recherche.fermer', 'Fermer la recherche', 'Zoeken sluiten')
) AS t(cle, fr, nl);