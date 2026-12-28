ALTER TABLE public.marques ADD COLUMN IF NOT EXISTS cle text GENERATED ALWAYS AS (lower(regexp_replace(btrim(nom), '\s+', ' ', 'g'))) STORED;
CREATE UNIQUE INDEX IF NOT EXISTS marques_cle_unique ON public.marques(cle);
GRANT SELECT ON public.marques TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.marques TO authenticated;
GRANT ALL ON public.marques TO service_role;
ALTER TABLE public.marques ENABLE ROW LEVEL SECURITY;
CREATE OR REPLACE FUNCTION interne.marque_nom_normaliser() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$ BEGIN NEW.nom:=regexp_replace(btrim(NEW.nom),'\s+',' ','g'); IF char_length(NEW.nom) NOT BETWEEN 1 AND 60 THEN RAISE EXCEPTION 'Nom de marque invalide' USING ERRCODE='23514'; END IF; RETURN NEW; END $$;
CREATE TRIGGER marque_nom_normaliser BEFORE INSERT OR UPDATE OF nom ON public.marques FOR EACH ROW EXECUTE FUNCTION interne.marque_nom_normaliser();
DO $$ DECLARE d text; BEGIN
SELECT pg_get_functiondef('public.produit_enregistrer(uuid,uuid,jsonb,jsonb,jsonb,boolean)'::regprocedure) INTO d;
d:=replace(d, 'IF NOT FOUND OR char_length(v_nom)', 'IF NOT FOUND OR v_modele IS NULL OR (v_cat.type_taille = ''pointures'' AND NULLIF(p_champs->>''marque_id'','''') IS NULL) OR (NULLIF(p_champs->>''marque_id'','''') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.marques WHERE public.marques.id = (p_champs->>''marque_id'')::uuid)) OR char_length(v_nom)');
EXECUTE d;
END $$;
CREATE OR REPLACE FUNCTION public.catalogue_marques(p_categorie uuid DEFAULT NULL, p_marques uuid[] DEFAULT '{}', p_tailles text[] DEFAULT '{}') RETURNS TABLE(rang integer,id uuid,reference text,nom text,categorie_id uuid,modele text,prix_centimes integer,photo text,photo_entiere boolean,tailles text[],derniere boolean,marque_id uuid,marque_nom text,chaussure boolean) LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
SELECT c.*,p.marque_id,m.nom,cat.type_taille='pointures' FROM public.catalogue_public() c JOIN public.produits p ON p.id=c.id JOIN public.categories cat ON cat.id=c.categorie_id LEFT JOIN public.marques m ON m.id=p.marque_id WHERE (p_categorie IS NULL OR c.categorie_id=p_categorie) AND (cardinality(p_marques)=0 OR p.marque_id=ANY(p_marques)) AND (cardinality(p_tailles)=0 OR c.tailles && p_tailles) ORDER BY c.rang;
$$;
REVOKE ALL ON FUNCTION public.catalogue_marques(uuid,uuid[],text[]) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.catalogue_marques(uuid,uuid[],text[]) TO service_role;
CREATE OR REPLACE FUNCTION public.produits_identite(p_admin uuid,p_lignes jsonb) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE l jsonb; n integer:=0; BEGIN
IF p_admin IS NULL OR NOT EXISTS(SELECT 1 FROM public.admins WHERE user_id=p_admin) THEN RAISE EXCEPTION 'Interdit' USING ERRCODE='42501'; END IF;
IF jsonb_typeof(p_lignes)<>'array' OR jsonb_array_length(p_lignes) NOT BETWEEN 1 AND 200 THEN RAISE EXCEPTION 'Liste invalide'; END IF;
FOR l IN SELECT * FROM jsonb_array_elements(p_lignes) LOOP
IF char_length(btrim(coalesce(l->>'modele',''))) NOT BETWEEN 1 AND 40 OR NOT EXISTS(SELECT 1 FROM public.produits p JOIN public.categories c ON c.id=p.categorie_id WHERE p.id=(l->>'id')::uuid AND (c.type_taille<>'pointures' OR NULLIF(l->>'marque_id','') IS NOT NULL)) THEN RAISE EXCEPTION 'Modèle et marque à compléter'; END IF;
UPDATE public.produits SET marque_id=NULLIF(l->>'marque_id','')::uuid,modele=btrim(l->>'modele') WHERE id=(l->>'id')::uuid; n:=n+1;
END LOOP; RETURN n; END $$;
REVOKE ALL ON FUNCTION public.produits_identite(uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.produits_identite(uuid,jsonb) TO service_role;