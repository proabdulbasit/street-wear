-- ===== Lecture directe fermée : seuls le serveur (service_role) et les admins lisent ces tables =====
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['apparence','categories','textes','produits','produit_photos','packs','pack_lignes','bulles','bulle_photos','villes_retrait'] LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_lecture_visiteur', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_lecture_connecte', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING ((SELECT interne.est_admin()))', t || '_lecture_admin', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon', t);
  END LOOP;
END $$;

-- ===== Fiche d'un produit : visible, catégorie active, encore en stock, boutique ouverte =====
-- Stock par taille plafonné à 5 ; une taille à zéro reste dans la liste pour être affichée barrée.
CREATE FUNCTION public.fiche_publique(p_reference text)
RETURNS TABLE (
  id uuid, reference text, nom text, categorie_id uuid, prix_centimes integer, conseil text,
  photos text[], tailles text[], quantites integer[]
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT
    p.id, p.reference, p.nom, p.categorie_id, p.prix_centimes,
    CASE WHEN c.conseil_taille THEN NULLIF(btrim(p.conseil_pointure), '') END,
    COALESCE((SELECT array_agg(ph.chemin ORDER BY ph.ordre, ph.id) FROM public.produit_photos ph WHERE ph.produit_id = p.id), '{}'),
    s.tailles, s.quantites
  FROM public.produits p
  JOIN public.categories c ON c.id = p.categorie_id AND c.actif
  JOIN LATERAL (
    SELECT array_agg(st.taille ORDER BY array_position(c.tailles, st.taille)) AS tailles,
           array_agg(LEAST(st.quantite, 5) ORDER BY array_position(c.tailles, st.taille)) AS quantites,
           sum(st.quantite) AS total
    FROM public.produit_stocks st
    WHERE st.produit_id = p.id AND st.taille = ANY (c.tailles)
  ) s ON s.total > 0
  WHERE p.visible AND interne.boutique_est_ouverte() AND p.reference = p_reference
$$;
REVOKE EXECUTE ON FUNCTION public.fiche_publique(text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fiche_publique(text) TO service_role;

-- ===== Articles d'un panier : prix actuel et stock plafonné à 5, pour les produits encore visibles =====
CREATE FUNCTION public.articles_publics(p_produits uuid[])
RETURNS TABLE (id uuid, categorie_id uuid, prix_centimes integer, tailles text[], quantites integer[])
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.id, p.categorie_id, p.prix_centimes,
    COALESCE(s.tailles, '{}'), COALESCE(s.quantites, '{}')
  FROM public.produits p
  JOIN public.categories c ON c.id = p.categorie_id AND c.actif
  LEFT JOIN LATERAL (
    SELECT array_agg(st.taille ORDER BY array_position(c.tailles, st.taille)) AS tailles,
           array_agg(LEAST(st.quantite, 5) ORDER BY array_position(c.tailles, st.taille)) AS quantites
    FROM public.produit_stocks st
    WHERE st.produit_id = p.id AND st.taille = ANY (c.tailles)
  ) s ON true
  WHERE p.visible AND interne.boutique_est_ouverte() AND p.id = ANY (p_produits)
$$;
REVOKE EXECUTE ON FUNCTION public.articles_publics(uuid[]) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.articles_publics(uuid[]) TO service_role;

-- ===== Textes de la fiche et de la barre du panier =====
INSERT INTO public.textes (cle, page, fr, nl, fr_depart, nl_depart)
SELECT t.cle, t.page, t.fr, t.nl, t.fr, t.nl FROM (VALUES
  ('fiche.fermer', 'fiche', 'Fermer', 'Sluiten'),
  ('fiche.photo', 'fiche', 'Photo {n} sur {total}', 'Foto {n} van {total}'),
  ('fiche.agrandir', 'fiche', 'Agrandir la photo', 'Foto vergroten'),
  ('fiche.fermer_photo', 'fiche', 'Fermer la photo', 'Foto sluiten'),
  ('fiche.reference', 'fiche', 'Réf. {ref}', 'Ref. {ref}'),
  ('fiche.pointure', 'fiche', 'Pointure', 'Schoenmaat'),
  ('fiche.taille', 'fiche', 'Taille', 'Maat'),
  ('fiche.epuisee', 'fiche', '{taille}, épuisée', '{taille}, uitverkocht'),
  ('fiche.derniere', 'fiche', 'Dernière en {taille}', 'Laatste in {taille}'),
  ('fiche.conseil', 'fiche', 'Conseil de pointure', 'Maatadvies'),
  ('fiche.quantite', 'fiche', 'Quantité', 'Aantal'),
  ('fiche.moins', 'fiche', 'Une pièce de moins', 'Eén stuk minder'),
  ('fiche.plus', 'fiche', 'Une pièce de plus', 'Eén stuk meer'),
  ('fiche.choisis_pointure', 'fiche', 'Choisis ta pointure', 'Kies je schoenmaat'),
  ('fiche.choisis_taille', 'fiche', 'Choisis ta taille', 'Kies je maat'),
  ('fiche.ajouter', 'fiche', 'Ajouter au panier', 'In winkelmandje'),
  ('fiche.ligne_pointure', 'fiche', 'Pointure {taille}', 'Maat {taille}'),
  ('fiche.ligne_taille', 'fiche', 'Taille {taille}', 'Maat {taille}'),
  ('fiche.ajoute', 'fiche', 'Ajouté ✓', 'Toegevoegd ✓'),
  ('fiche.vendu', 'fiche', 'Vient d''être vendu', 'Net verkocht'),
  ('fiche.deja', 'fiche', 'Déjà dans ton panier', 'Al in je winkelmandje'),
  ('fiche.indisponible', 'fiche', 'Ce produit n''est plus disponible.', 'Dit product is niet meer beschikbaar.'),
  ('panier.barre', 'panier', 'Ton panier · {n} {mot}', 'Je winkelmandje · {n} {mot}'),
  ('panier.piece', 'panier', 'pièce', 'stuk'),
  ('panier.pieces', 'panier', 'pièces', 'stuks'),
  ('panier.voir', 'panier', 'Voir · {prix}', 'Bekijk · {prix}'),
  ('panier.voir_sans_prix', 'panier', 'Voir', 'Bekijk'),
  ('panier.pack', 'panier', '{nom} : {faits} sur {total}', '{nom}: {faits} van {total}')
) AS t(cle, page, fr, nl);