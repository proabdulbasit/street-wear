DROP FUNCTION public.catalogue_public();
CREATE FUNCTION public.catalogue_public()
RETURNS TABLE (
  rang integer, id uuid, reference text, nom text, categorie_id uuid, modele text,
  prix_centimes integer, photo text, photo_entiere boolean, tailles text[], derniere boolean
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT
    (row_number() OVER (ORDER BY p.ordre, c.ordre, p.cree_le DESC, p.id))::integer,
    p.id, p.reference, p.nom, p.categorie_id, NULLIF(btrim(p.modele), ''), p.prix_centimes,
    f.chemin, COALESCE(f.affichage = 'entiere', false),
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
  LEFT JOIN LATERAL (
    SELECT ph.chemin, ph.affichage FROM public.produit_photos ph
    WHERE ph.produit_id = p.id ORDER BY ph.ordre, ph.id LIMIT 1
  ) f ON true
  WHERE p.visible AND interne.boutique_est_ouverte()
$$;
REVOKE EXECUTE ON FUNCTION public.catalogue_public() FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.catalogue_public() TO service_role;

INSERT INTO public.textes (cle, page, fr, nl, fr_depart, nl_depart)
VALUES ('catalogue.tailles_de_a', 'catalogue', '{de} à {a}', '{de} tot {a}', '{de} à {a}', '{de} tot {a}')
ON CONFLICT (cle) DO NOTHING;