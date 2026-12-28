ALTER TABLE public.produits ADD COLUMN tailles text[];
COMMENT ON COLUMN public.produits.tailles IS 'Tailles propres au produit ; null conserve les tailles de sa catégorie.';
ALTER TABLE public.produit_stocks DROP CONSTRAINT produit_stocks_taille_check;
ALTER TABLE public.produit_stocks ADD CONSTRAINT produit_stocks_taille_check CHECK (char_length(taille) BETWEEN 1 AND 12);
CREATE INDEX IF NOT EXISTS commande_articles_produit_taille_idx ON public.commande_articles(produit_id, taille, commande_id);
CREATE OR REPLACE FUNCTION interne.normaliser_taille(p_taille text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path=public AS $$ SELECT upper(btrim(regexp_replace(COALESCE(p_taille,''),'[[:space:]]+',' ','g'))) $$;
CREATE OR REPLACE FUNCTION interne.rang_taille(p_taille text) RETURNS numeric LANGUAGE plpgsql IMMUTABLE SET search_path=public AS $$
DECLARE v text:=interne.normaliser_taille(p_taille); m text[]; r integer;
BEGIN
r:=array_position(ARRAY['XS','S','M','L','XL','XXL','3XL','4XL'],v); IF r IS NOT NULL THEN RETURN r; END IF;
IF v ~ '^[0-9]+([.,][0-9]+)?$' THEN RETURN replace(v,',','.')::numeric; END IF;
m:=regexp_match(v,'^([0-9]+) ([0-9]+)/([0-9]+)$'); IF m IS NOT NULL AND m[3]::numeric>0 THEN RETURN m[1]::numeric+m[2]::numeric/m[3]::numeric; END IF;
RETURN 1000000;
END $$;
CREATE OR REPLACE FUNCTION interne.ordonner_tailles(p_tailles text[]) RETURNS text[] LANGUAGE sql IMMUTABLE SET search_path=public AS $$ SELECT COALESCE(array_agg(t ORDER BY interne.rang_taille(t),t),'{}') FROM (SELECT DISTINCT unnest(p_tailles) t) s $$;
REVOKE ALL ON FUNCTION interne.normaliser_taille(text),interne.rang_taille(text),interne.ordonner_tailles(text[]) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION interne.normaliser_taille(text),interne.rang_taille(text),interne.ordonner_tailles(text[]) TO service_role;
CREATE OR REPLACE FUNCTION interne.proteger_tailles_produit() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
IF current_user NOT IN ('postgres','service_role','supabase_admin') AND ((TG_OP='INSERT' AND NEW.tailles IS NOT NULL) OR (TG_OP='UPDATE' AND NEW.tailles IS DISTINCT FROM OLD.tailles)) THEN RAISE EXCEPTION 'Modification des tailles réservée au serveur' USING ERRCODE='42501'; END IF;
RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION interne.proteger_tailles_produit() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER proteger_tailles_produit BEFORE INSERT OR UPDATE OF tailles ON public.produits FOR EACH ROW EXECUTE FUNCTION interne.proteger_tailles_produit();
CREATE OR REPLACE FUNCTION public.produit_taille_modifier(p_admin uuid,p_produit uuid,p_action text,p_taille text,p_attendu integer) RETURNS TABLE(etat text,detail jsonb) LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_taille text:=interne.normaliser_taille(p_taille); v_tailles text[]; v_visible boolean; v_type text; v_stock integer; v_numeros jsonb;
BEGIN
IF p_admin IS NULL OR NOT EXISTS(SELECT 1 FROM public.admins a WHERE a.user_id=p_admin) THEN RETURN QUERY SELECT 'interdit'::text,NULL::jsonb; RETURN; END IF;
SELECT COALESCE(p.tailles,c.tailles),p.visible,c.type_taille INTO v_tailles,v_visible,v_type FROM public.produits p JOIN public.categories c ON c.id=p.categorie_id WHERE p.id=p_produit FOR UPDATE OF p;
IF NOT FOUND THEN RETURN QUERY SELECT 'absent'::text,NULL::jsonb; RETURN; END IF;
IF v_type='unique' OR p_action NOT IN ('ajouter','supprimer') OR char_length(v_taille) NOT BETWEEN 1 AND 12 OR p_attendu IS NULL OR p_attendu<0 THEN RETURN QUERY SELECT 'invalide'::text,NULL::jsonb; RETURN; END IF;
IF p_action='ajouter' THEN
IF EXISTS(SELECT 1 FROM unnest(v_tailles) t WHERE interne.normaliser_taille(t)=v_taille) THEN RETURN QUERY SELECT 'doublon'::text,NULL::jsonb; RETURN; END IF;
IF cardinality(v_tailles)>=60 THEN RETURN QUERY SELECT 'invalide'::text,NULL::jsonb; RETURN; END IF;
INSERT INTO public.produit_stocks(produit_id,taille,quantite) VALUES(p_produit,v_taille,0); v_tailles:=array_append(v_tailles,v_taille);
ELSE
IF NOT(v_taille=ANY(v_tailles)) THEN RETURN QUERY SELECT 'absent'::text,NULL::jsonb; RETURN; END IF;
SELECT s.quantite INTO v_stock FROM public.produit_stocks s WHERE s.produit_id=p_produit AND s.taille=v_taille FOR UPDATE; v_stock:=COALESCE(v_stock,0);
IF v_stock<>p_attendu THEN RETURN QUERY SELECT 'conflit'::text,jsonb_build_object('taille',v_taille,'attendu',p_attendu,'actuel',v_stock,'voulu',0); RETURN; END IF;
SELECT jsonb_agg(c.numero ORDER BY c.numero) INTO v_numeros FROM public.commandes c WHERE c.statut='a_valider' AND EXISTS(SELECT 1 FROM public.commande_articles a WHERE a.commande_id=c.id AND a.produit_id=p_produit AND a.taille=v_taille);
IF v_numeros IS NOT NULL THEN RETURN QUERY SELECT 'commande'::text,v_numeros; RETURN; END IF;
IF v_visible AND cardinality(v_tailles)<=1 THEN RETURN QUERY SELECT 'derniere'::text,NULL::jsonb; RETURN; END IF;
DELETE FROM public.produit_stocks s WHERE s.produit_id=p_produit AND s.taille=v_taille; v_tailles:=array_remove(v_tailles,v_taille);
END IF;
v_tailles:=interne.ordonner_tailles(v_tailles); UPDATE public.produits p SET tailles=v_tailles WHERE p.id=p_produit;
RETURN QUERY SELECT 'ok'::text,jsonb_build_object('tailles',v_tailles,'stocks',COALESCE((SELECT jsonb_object_agg(s.taille,s.quantite) FROM public.produit_stocks s WHERE s.produit_id=p_produit),'{}'::jsonb));
END $$;
REVOKE ALL ON FUNCTION public.produit_taille_modifier(uuid,uuid,text,text,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.produit_taille_modifier(uuid,uuid,text,text,integer) TO service_role;
DO $migration$
DECLARE f text; n text;
BEGIN
FOREACH n IN ARRAY ARRAY['catalogue_public()','fiche_publique(text)','articles_publics(uuid[])'] LOOP
f:=pg_get_functiondef(('public.'||n)::regprocedure);
f:=replace(f,'array_position(c.tailles, st.taille)','interne.rang_taille(st.taille), st.taille');
f:=replace(f,'st.taille = ANY (c.tailles)','st.taille = ANY (COALESCE(p.tailles, c.tailles))');
EXECUTE f;
END LOOP;
f:=pg_get_functiondef('public.stock_enregistrer(uuid,uuid,jsonb)'::regprocedure);
f:=replace(f,'SELECT c.tailles INTO v_tailles','SELECT COALESCE(p.tailles, c.tailles) INTO v_tailles'); EXECUTE f;
f:=pg_get_functiondef('public.produit_enregistrer(uuid,uuid,jsonb,jsonb,jsonb,boolean)'::regprocedure);
f:=replace(f,'v_manque jsonb; v_visible boolean;','v_manque jsonb; v_visible boolean; v_tailles text[]; v_ancienne_cat uuid;');
f:=replace(f,'OR NOT interne.stock_lignes_valides(p_stocks, v_cat.tailles)', $a$OR COALESCE(jsonb_typeof(p_stocks), '') <> 'array'$a$);
f:=replace(f,'  IF v_id IS NOT NULL THEN', $a$  v_tailles:=v_cat.tailles;
  IF v_id IS NOT NULL THEN$a$);
f:=replace(f,'    PERFORM 1 FROM public.produits p WHERE p.id = v_id FOR UPDATE;', '    SELECT p.categorie_id, COALESCE(p.tailles,v_cat.tailles) INTO v_ancienne_cat,v_tailles FROM public.produits p WHERE p.id=v_id FOR UPDATE;');
f:=replace(f,'    PERFORM s.id FROM public.produit_stocks', $a$    IF v_ancienne_cat<>v_cat.id THEN v_tailles:=v_cat.tailles; END IF;
    IF NOT interne.stock_lignes_valides(p_stocks,v_tailles) THEN RETURN QUERY SELECT 'invalide'::text,v_id,NULL::jsonb; RETURN; END IF;
    PERFORM s.id FROM public.produit_stocks$a$);
f:=replace(f,'NOT (s.taille = ANY (v_cat.tailles))','v_ancienne_cat<>v_cat.id AND NOT (s.taille = ANY (v_tailles))');
f:=replace(f,'    DELETE FROM public.produit_stocks s WHERE', $a$    IF EXISTS(SELECT 1 FROM public.commandes c JOIN public.commande_articles a ON a.commande_id=c.id WHERE c.statut='a_valider' AND a.produit_id=v_id AND v_ancienne_cat<>v_cat.id AND NOT(a.taille=ANY(v_tailles))) THEN RETURN QUERY SELECT 'commande'::text,v_id,NULL::jsonb; RETURN; END IF;
    DELETE FROM public.produit_stocks s WHERE$a$);
f:=replace(f,'conseil_pointure = v_conseil, visible = false','conseil_pointure = v_conseil, visible = false, tailles=CASE WHEN v_ancienne_cat<>v_cat.id THEN NULL ELSE p.tailles END');
f:=replace(f,$a$  ELSE
    INSERT INTO public.produits$a$, $b$  ELSE
    IF p_champs ? 'tailles' THEN
      SELECT array_agg(interne.normaliser_taille(t)) INTO v_tailles FROM jsonb_array_elements_text(p_champs->'tailles') t;
      v_tailles:=COALESCE(v_tailles,'{}');
      IF cardinality(v_tailles)>60 OR EXISTS(SELECT 1 FROM unnest(v_tailles) t WHERE char_length(t) NOT BETWEEN 1 AND 12) OR cardinality(v_tailles)<>cardinality(interne.ordonner_tailles(v_tailles)) OR (v_cat.type_taille='unique' AND v_tailles<>v_cat.tailles) THEN RETURN QUERY SELECT 'invalide'::text,NULL::uuid,NULL::jsonb; RETURN; END IF;
    END IF;
    IF NOT interne.stock_lignes_valides(p_stocks,v_tailles) THEN RETURN QUERY SELECT 'invalide'::text,NULL::uuid,NULL::jsonb; RETURN; END IF;
    INSERT INTO public.produits$b$);
f:=replace(f,$a$visible, ordre)
      VALUES$a$, $b$visible, ordre, tailles)
      VALUES$b$);
f:=replace(f,'COALESCE((SELECT max(p.ordre) FROM public.produits p WHERE p.categorie_id = v_cat.id), 0) + 1)', 'COALESCE((SELECT max(p.ordre) FROM public.produits p WHERE p.categorie_id = v_cat.id), 0) + 1, interne.ordonner_tailles(v_tailles))');
f:=replace(f,'      RETURNING produits.id INTO v_id;', $a$      RETURNING produits.id INTO v_id;
    INSERT INTO public.produit_stocks(produit_id,taille,quantite) SELECT v_id,t,0 FROM unnest(v_tailles) t;$a$);
EXECUTE f;
END $migration$;
CREATE OR REPLACE VIEW public.produits_admin WITH (security_invoker=true) AS
SELECT p.id,p.reference,p.nom,p.categorie_id,p.modele,p.prix_centimes,p.conseil_pointure,p.visible,p.ordre,p.cree_le,
(SELECT ph.chemin FROM public.produit_photos ph WHERE ph.produit_id=p.id ORDER BY ph.ordre,ph.id LIMIT 1) AS photo,
(SELECT count(*)::integer FROM public.produit_photos ph WHERE ph.produit_id=p.id) AS nombre_photos,
COALESCE((SELECT sum(s.quantite)::integer FROM public.produit_stocks s WHERE s.produit_id=p.id),0) AS stock_total,
COALESCE((SELECT jsonb_object_agg(s.taille,s.quantite) FROM public.produit_stocks s WHERE s.produit_id=p.id),'{}'::jsonb) AS stocks,
EXISTS(SELECT 1 FROM public.produit_stocks s WHERE s.produit_id=p.id AND s.quantite BETWEEN 1 AND COALESCE((SELECT r.seuil_stock_bas FROM public.reglages r LIMIT 1),1)) AS stock_bas,
COALESCE(p.tailles,(SELECT c.tailles FROM public.categories c WHERE c.id=p.categorie_id)) AS tailles
FROM public.produits p;