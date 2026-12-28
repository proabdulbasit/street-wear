ALTER TABLE public.commande_articles ADD COLUMN ordre integer NOT NULL DEFAULT 0;
CREATE OR REPLACE FUNCTION public.textes_valeur_depart() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF btrim(COALESCE(NEW.fr,'')) = '' THEN NEW.fr := NEW.fr_depart; END IF;
  NEW.nl := COALESCE(NEW.nl,''); NEW.en := COALESCE(NEW.en,'');
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.creer_commande(p_cle text, p_origine text, p_commande jsonb, p_articles jsonb, p_message text)
RETURNS TABLE (etat text, numero integer)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_numero integer; v_id uuid;
  v_code text := NULLIF(p_commande->>'code', '');
  v_packs jsonb; v_reg public.reglages%ROWTYPE; v_app public.apparence%ROWTYPE;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended(p_cle, 0));
  SELECT c.numero INTO v_numero FROM public.commandes c WHERE c.cle_unique = p_cle;
  IF FOUND THEN RETURN QUERY SELECT 'ok'::text, v_numero; RETURN; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('origine:'||p_origine, 0));
  SELECT * INTO v_reg FROM public.reglages WHERE id FOR SHARE;
  SELECT * INTO v_app FROM public.apparence WHERE id FOR SHARE;
  IF NOT COALESCE(v_reg.boutique_ouverte,false) OR COALESCE(v_reg.numero_whatsapp,'') = '' THEN
    RETURN QUERY SELECT 'ferme'::text, NULL::integer; RETURN;
  END IF;
  IF (SELECT count(*) FROM public.commandes c WHERE c.origine = p_origine AND c.cree_le > now() - interval '1 hour') >= 5 THEN
    RETURN QUERY SELECT 'trop'::text, NULL::integer; RETURN;
  END IF;
  IF p_commande->>'mode' NOT IN ('retrait','livraison') OR p_commande->>'langue' NOT IN ('fr','nl','en')
    OR char_length(btrim(p_commande->>'prenom')) NOT BETWEEN 1 AND 30
    OR char_length(COALESCE(p_commande->>'precision','')) > 140
    OR jsonb_typeof(p_articles) <> 'array' OR jsonb_array_length(p_articles) NOT BETWEEN 1 AND 60 THEN
    RETURN QUERY SELECT 'invalide'::text, NULL::integer; RETURN;
  END IF;
  IF p_commande->>'mode' = 'retrait' THEN
    PERFORM 1 FROM public.villes_retrait v WHERE v.actif AND v.id = (p_commande->>'ville_id')::uuid
      AND v.nom = p_commande->>'ville' FOR SHARE;
    IF NOT FOUND OR NOT v_app.retrait_actif THEN RETURN QUERY SELECT 'invalide'::text, NULL::integer; RETURN; END IF;
  ELSE
    IF NOT v_app.livraison_active OR (SELECT sum(x.quantite) FROM jsonb_to_recordset(p_articles) AS x(quantite integer)) < v_app.livraison_min_articles THEN
      RETURN QUERY SELECT 'invalide'::text, NULL::integer; RETURN;
    END IF;
  END IF;
  -- Les lignes utilisées restent stables pendant leur copie, sans modifier le stock.
  PERFORM p.id FROM public.produits p WHERE p.id IN (SELECT x.produit_id FROM jsonb_to_recordset(p_articles) AS x(produit_id uuid)) ORDER BY p.id FOR SHARE;
  PERFORM s.id FROM public.produit_stocks s WHERE s.produit_id IN (SELECT x.produit_id FROM jsonb_to_recordset(p_articles) AS x(produit_id uuid)) ORDER BY s.id FOR SHARE;
  IF EXISTS (
    SELECT 1 FROM jsonb_to_recordset(p_articles) AS x(produit_id uuid, taille text, prix_centimes integer, quantite integer)
    LEFT JOIN public.produits p ON p.id=x.produit_id AND p.visible
    LEFT JOIN public.categories cat ON cat.id=p.categorie_id AND cat.actif
    LEFT JOIN public.produit_stocks s ON s.produit_id=x.produit_id AND s.taille=x.taille
    WHERE p.id IS NULL OR cat.id IS NULL OR x.quantite NOT BETWEEN 1 AND 99 OR COALESCE(s.quantite,0)<x.quantite
  ) THEN RETURN QUERY SELECT 'epuise'::text, NULL::integer; RETURN; END IF;
  IF EXISTS (SELECT 1 FROM jsonb_to_recordset(p_articles) AS x(produit_id uuid,prix_centimes integer)
    JOIN public.produits p ON p.id=x.produit_id WHERE p.prix_centimes<>x.prix_centimes) THEN
    RETURN QUERY SELECT 'change'::text, NULL::integer; RETURN;
  END IF;
  LOCK TABLE public.packs, public.pack_lignes IN SHARE MODE;
  SELECT COALESCE(jsonb_agg(jsonb_build_object('id', p.id,'prix_centimes',p.prix_centimes,'lignes',
    (SELECT COALESCE(jsonb_agg(jsonb_build_object('categorie_id',l.categorie_id,'quantite',l.quantite,'produits',l.produits_autorises) ORDER BY l.ordre,l.id),'[]'::jsonb) FROM public.pack_lignes l WHERE l.pack_id=p.id)) ORDER BY p.id),'[]'::jsonb)
    INTO v_packs FROM public.packs p WHERE p.actif AND (p.debut IS NULL OR p.debut <= now()) AND (p.fin IS NULL OR p.fin > now());
  IF v_packs IS DISTINCT FROM p_commande->'packs_verifies' THEN RETURN QUERY SELECT 'change'::text, NULL::integer; RETURN; END IF;
  IF v_code IS NOT NULL THEN
    UPDATE public.codes_promo cp SET utilisations=cp.utilisations+1
      WHERE cp.code=v_code AND cp.actif AND (cp.fin IS NULL OR cp.fin>now())
      AND (cp.max_utilisations IS NULL OR cp.utilisations<cp.max_utilisations)
      AND cp.type=p_commande->'code_copie'->>'type'
      AND cp.valeur=(p_commande->'code_copie'->>'valeur')::integer
      AND cp.cumul_pack=(p_commande->'code_copie'->>'cumul_pack')::boolean;
    IF NOT FOUND THEN RETURN QUERY SELECT 'code'::text, NULL::integer; RETURN; END IF;
  END IF;
  v_numero := nextval('public.commandes_numero_seq');
  INSERT INTO public.commandes (numero, cle_unique, statut, prenom, mode, ville, "precision", langue,
      sous_total, remise_pack, pack_copie, code, code_copie, remise_code, total, message, origine)
    VALUES (v_numero,p_cle,'a_valider',p_commande->>'prenom',p_commande->>'mode',NULLIF(p_commande->>'ville',''),NULLIF(p_commande->>'precision',''),p_commande->>'langue',
      (p_commande->>'sous_total')::integer,(p_commande->>'remise_pack')::integer,p_commande->'pack_copie',v_code,p_commande->'code_copie',
      (p_commande->>'remise_code')::integer,(p_commande->>'total')::integer,replace(p_message,'{numero}',v_numero::text),p_origine)
    RETURNING id INTO v_id;
  INSERT INTO public.commande_articles (commande_id,produit_id,nom,reference,taille,prix_centimes,quantite,photo,ordre)
    SELECT v_id,x.produit_id,x.nom,x.reference,x.taille,x.prix_centimes,x.quantite,x.photo,x.ordre
    FROM jsonb_to_recordset(p_articles) AS x(produit_id uuid,nom text,reference text,taille text,prix_centimes integer,quantite integer,photo text,ordre integer);
  RETURN QUERY SELECT 'ok'::text,v_numero;
END $$;
REVOKE EXECUTE ON FUNCTION public.creer_commande(text,text,jsonb,jsonb,text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.creer_commande(text,text,jsonb,jsonb,text) TO service_role;

CREATE OR REPLACE FUNCTION public.essai_code_promo(p_origine text,p_code text)
RETURNS TABLE(etat text,code text,type text,valeur integer,cumul_pack boolean)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_origine integer; v_site integer; v_code public.codes_promo%ROWTYPE;
BEGIN
  DELETE FROM public.essais_code e WHERE e.cree_le < now()-interval '24 hours';
  SELECT cp.* INTO v_code FROM public.codes_promo cp WHERE cp.code=upper(btrim(p_code)) AND cp.actif
    AND (cp.fin IS NULL OR cp.fin>now()) AND (cp.max_utilisations IS NULL OR cp.utilisations<cp.max_utilisations);
  IF FOUND THEN RETURN QUERY SELECT 'ok'::text,v_code.code,v_code.type,v_code.valeur,v_code.cumul_pack; RETURN; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('codes:'||p_origine,0));
  SELECT count(*) FILTER(WHERE e.origine=p_origine),count(*) INTO v_origine,v_site FROM public.essais_code e WHERE e.cree_le>now()-interval '15 minutes';
  IF v_origine>=8 OR v_site>=200 THEN RETURN QUERY SELECT 'trop'::text,NULL::text,NULL::text,NULL::integer,NULL::boolean; RETURN; END IF;
  INSERT INTO public.essais_code(origine) VALUES(p_origine);
  RETURN QUERY SELECT 'inconnu'::text,NULL::text,NULL::text,NULL::integer,NULL::boolean;
END $$;
REVOKE EXECUTE ON FUNCTION public.essai_code_promo(text,text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.essai_code_promo(text,text) TO service_role;