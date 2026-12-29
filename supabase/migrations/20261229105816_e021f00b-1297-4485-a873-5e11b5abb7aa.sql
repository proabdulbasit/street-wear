DO $$
DECLARE
  avant text;
  apres text;
BEGIN
  SELECT pg_get_functiondef('public.catalogue_public()'::regprocedure) INTO avant;
  apres := replace(avant, 'ORDER BY c.ordre, c.nom_fr, c.id, p.ordre, p.cree_le DESC, p.id', 'ORDER BY p.cree_le DESC, p.id');
  IF apres = avant THEN
    RAISE EXCEPTION 'catalogue_public : tri introuvable';
  END IF;
  EXECUTE apres;

  SELECT pg_get_functiondef('public.creer_commande(text,text,jsonb,jsonb,text)'::regprocedure) INTO avant;
  apres := replace(avant, 'interval ''1 hour'') >= 5 THEN', 'interval ''1 hour'') >= 30 THEN');
  IF apres = avant THEN
    RAISE EXCEPTION 'creer_commande : limite introuvable';
  END IF;
  EXECUTE apres;
END $$;

DROP FUNCTION public.catalogue_marques(uuid, uuid[], text[]);

CREATE FUNCTION public.catalogue_marques(p_categorie uuid DEFAULT NULL::uuid, p_marques uuid[] DEFAULT '{}'::uuid[], p_tailles text[] DEFAULT '{}'::text[])
 RETURNS TABLE(rang integer, id uuid, reference text, nom text, categorie_id uuid, modele text, prix_centimes integer, photo text, photo_entiere boolean, tailles text[], derniere boolean, marque_id uuid, marque_nom text, chaussure boolean, toutes_tailles text[])
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
SELECT c.*,p.marque_id,m.nom,cat.type_taille='pointures',
  COALESCE((SELECT array_agg(st.taille ORDER BY interne.rang_taille(st.taille), st.taille) FROM public.produit_stocks st WHERE st.produit_id = p.id AND st.taille = ANY (COALESCE(p.tailles, cat.tailles))), '{}')
FROM public.catalogue_public() c JOIN public.produits p ON p.id=c.id JOIN public.categories cat ON cat.id=c.categorie_id LEFT JOIN public.marques m ON m.id=p.marque_id WHERE (p_categorie IS NULL OR c.categorie_id=p_categorie) AND (cardinality(p_marques)=0 OR p.marque_id=ANY(p_marques)) AND (cardinality(p_tailles)=0 OR c.tailles && p_tailles) ORDER BY c.rang;
$function$;

REVOKE ALL ON FUNCTION public.catalogue_marques(uuid, uuid[], text[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.catalogue_marques(uuid, uuid[], text[]) TO service_role;

UPDATE public.textes
SET fr = 'Retrait ou livraison ?', nl = 'Afhalen of leveren?', en = 'Pickup or delivery?'
WHERE cle = 'panier.recuperer';

UPDATE public.apparence
SET description = 'Ton style commence ici. | Jouw stijl begint hier.',
    description_nl = 'Ton style commence ici. | Jouw stijl begint hier.',
    description_en = 'Ton style commence ici. | Jouw stijl begint hier.'
WHERE id IS NOT NULL;