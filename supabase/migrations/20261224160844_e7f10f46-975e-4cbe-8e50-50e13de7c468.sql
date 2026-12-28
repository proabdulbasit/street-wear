CREATE SCHEMA IF NOT EXISTS interne;
GRANT USAGE ON SCHEMA interne TO anon, authenticated, service_role;

ALTER FUNCTION public.est_admin() SET SCHEMA interne;
ALTER FUNCTION public.boutique_est_ouverte() SET SCHEMA interne;
ALTER FUNCTION public.photo_dans_commande(text) SET SCHEMA interne;

CREATE OR REPLACE FUNCTION public.stocks_publics(p_produits uuid[] DEFAULT NULL)
RETURNS TABLE (produit_id uuid, taille text, quantite integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT s.produit_id, s.taille, LEAST(s.quantite, 5)
  FROM public.produit_stocks s
  JOIN public.produits p ON p.id = s.produit_id
  WHERE p.visible
    AND interne.boutique_est_ouverte()
    AND (p_produits IS NULL OR s.produit_id = ANY (p_produits))
$$;

REVOKE EXECUTE ON FUNCTION public.stocks_publics(uuid[]) FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.fermeture_publique() FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.stocks_publics(uuid[]) TO service_role;
GRANT EXECUTE ON FUNCTION public.fermeture_publique() TO service_role;