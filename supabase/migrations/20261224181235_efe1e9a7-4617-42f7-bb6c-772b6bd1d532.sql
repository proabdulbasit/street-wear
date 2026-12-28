-- ===== Couleur d'accent : bleu à la place du jaune fluo =====
ALTER TABLE public.apparence ALTER COLUMN couleur_accent SET DEFAULT '#07a9d7';
UPDATE public.apparence SET couleur_accent = '#07a9d7' WHERE lower(couleur_accent) = '#dfff3f';

-- ===== Bulles : couleur « bleu », utilisée par le PACK FOLIE =====
ALTER TABLE public.bulles DROP CONSTRAINT bulles_couleur_check;
ALTER TABLE public.bulles ADD CONSTRAINT bulles_couleur_check
  CHECK (couleur IN ('bleu', 'jaune_fluo', 'bleu_nuit', 'bordeaux', 'vert', 'violet', 'noir', 'sable'));
UPDATE public.bulles SET couleur = 'bleu' WHERE type = 'promo' AND pack_id IS NOT NULL AND couleur = 'jaune_fluo';

-- ===== Photos d'un produit : « remplir » la zone ou « photo entière » =====
ALTER TABLE public.produit_photos
  ADD COLUMN affichage text NOT NULL DEFAULT 'remplir' CHECK (affichage IN ('remplir', 'entiere'));

DROP FUNCTION public.fiche_publique(text);
CREATE FUNCTION public.fiche_publique(p_reference text)
RETURNS TABLE (
  id uuid, reference text, nom text, categorie_id uuid, prix_centimes integer, conseil text,
  photos text[], photos_entieres boolean[], tailles text[], quantites integer[]
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT
    p.id, p.reference, p.nom, p.categorie_id, p.prix_centimes,
    CASE WHEN c.conseil_taille THEN NULLIF(btrim(p.conseil_pointure), '') END,
    COALESCE((SELECT array_agg(ph.chemin ORDER BY ph.ordre, ph.id) FROM public.produit_photos ph WHERE ph.produit_id = p.id), '{}'),
    COALESCE((SELECT array_agg(ph.affichage = 'entiere' ORDER BY ph.ordre, ph.id) FROM public.produit_photos ph WHERE ph.produit_id = p.id), '{}'),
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