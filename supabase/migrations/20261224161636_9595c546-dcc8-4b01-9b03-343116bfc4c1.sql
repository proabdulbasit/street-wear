CREATE VIEW public.produits_admin WITH (security_invoker = true) AS
SELECT
  p.id, p.reference, p.nom, p.categorie_id, p.modele, p.prix_centimes, p.conseil_pointure,
  p.visible, p.ordre, p.cree_le,
  (SELECT ph.chemin FROM public.produit_photos ph WHERE ph.produit_id = p.id ORDER BY ph.ordre, ph.id LIMIT 1) AS photo,
  (SELECT count(*)::integer FROM public.produit_photos ph WHERE ph.produit_id = p.id) AS nombre_photos,
  COALESCE((SELECT sum(s.quantite)::integer FROM public.produit_stocks s WHERE s.produit_id = p.id), 0) AS stock_total,
  COALESCE((SELECT jsonb_object_agg(s.taille, s.quantite) FROM public.produit_stocks s WHERE s.produit_id = p.id), '{}'::jsonb) AS stocks
FROM public.produits p;

REVOKE ALL ON public.produits_admin FROM public, anon, authenticated;
GRANT SELECT ON public.produits_admin TO authenticated;
GRANT ALL ON public.produits_admin TO service_role;