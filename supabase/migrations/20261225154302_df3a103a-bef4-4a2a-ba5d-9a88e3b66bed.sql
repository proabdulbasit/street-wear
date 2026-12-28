CREATE OR REPLACE FUNCTION public.produit_stocks_taille_valide() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_tailles text[];
BEGIN
SELECT COALESCE(p.tailles,c.tailles) INTO v_tailles FROM public.produits p JOIN public.categories c ON c.id=p.categorie_id WHERE p.id=NEW.produit_id;
IF NOT(NEW.taille=ANY(COALESCE(v_tailles,'{}'))) THEN RAISE EXCEPTION 'Taille % non proposée pour ce produit',NEW.taille; END IF;
RETURN NEW;
END $$;
DO $migration$
DECLARE f text;
BEGIN
f:=pg_get_functiondef('public.produit_taille_modifier(uuid,uuid,text,text,integer)'::regprocedure);
f:=replace(f,'INSERT INTO public.produit_stocks(produit_id,taille,quantite) VALUES(p_produit,v_taille,0); v_tailles:=array_append(v_tailles,v_taille);', 'v_tailles:=array_append(v_tailles,v_taille); UPDATE public.produits p SET tailles=v_tailles WHERE p.id=p_produit; INSERT INTO public.produit_stocks(produit_id,taille,quantite) VALUES(p_produit,v_taille,0);');
EXECUTE f;
END $migration$;