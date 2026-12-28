ALTER TABLE public.reglages ADD COLUMN seuil_stock_bas integer NOT NULL DEFAULT 1 CHECK (seuil_stock_bas BETWEEN 1 AND 99);

CREATE OR REPLACE VIEW public.produits_admin WITH (security_invoker = true) AS
SELECT id, reference, nom, categorie_id, modele, prix_centimes, conseil_pointure, visible, ordre, cree_le,
  (SELECT ph.chemin FROM public.produit_photos ph WHERE ph.produit_id = p.id ORDER BY ph.ordre, ph.id LIMIT 1) AS photo,
  (SELECT count(*)::integer FROM public.produit_photos ph WHERE ph.produit_id = p.id) AS nombre_photos,
  COALESCE((SELECT sum(s.quantite)::integer FROM public.produit_stocks s WHERE s.produit_id = p.id), 0) AS stock_total,
  COALESCE((SELECT jsonb_object_agg(s.taille, s.quantite) FROM public.produit_stocks s WHERE s.produit_id = p.id), '{}'::jsonb) AS stocks,
  EXISTS (SELECT 1 FROM public.produit_stocks s WHERE s.produit_id = p.id
    AND s.quantite BETWEEN 1 AND COALESCE((SELECT r.seuil_stock_bas FROM public.reglages r LIMIT 1), 1)) AS stock_bas
FROM public.produits p;

-- Nombre de produits par filtre, avec les droits de la personne connectée.
CREATE FUNCTION public.produits_compteurs() RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
  SELECT jsonb_build_object(
    'epuises', count(*) FILTER (WHERE a.stock_total = 0),
    'bientot', count(*) FILTER (WHERE a.stock_bas),
    'caches', count(*) FILTER (WHERE NOT a.visible),
    'categories', COALESCE((SELECT jsonb_object_agg(g.c, g.n) FROM (
        SELECT p.categorie_id::text AS c, count(*) AS n FROM public.produits p GROUP BY p.categorie_id) g), '{}'::jsonb),
    'seuil', COALESCE((SELECT r.seuil_stock_bas FROM public.reglages r LIMIT 1), 1))
  FROM public.produits_admin a
$$;
REVOKE ALL ON FUNCTION public.produits_compteurs() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.produits_compteurs() TO authenticated, service_role;

-- Un produit ne devient visible qu'avec une photo, un titre et un prix.
CREATE FUNCTION public.produits_publication() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT NEW.visible THEN RETURN NEW; END IF;
  IF (TG_OP = 'INSERT' OR NOT OLD.visible OR NEW.nom IS DISTINCT FROM OLD.nom OR NEW.prix_centimes IS DISTINCT FROM OLD.prix_centimes)
     AND (btrim(NEW.nom) = '' OR NEW.prix_centimes <= 0) THEN
    RAISE EXCEPTION 'Produit incomplet : un titre et un prix sont obligatoires pour l''afficher' USING ERRCODE = 'check_violation';
  END IF;
  IF (TG_OP = 'INSERT' OR NOT OLD.visible)
     AND NOT EXISTS (SELECT 1 FROM public.produit_photos ph WHERE ph.produit_id = NEW.id) THEN
    RAISE EXCEPTION 'Produit incomplet : une photo est obligatoire pour l''afficher' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.produits_publication() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER produits_publication BEFORE INSERT OR UPDATE ON public.produits
  FOR EACH ROW EXECUTE FUNCTION public.produits_publication();

CREATE FUNCTION public.produit_photos_derniere() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.produits p SET visible = false
    WHERE p.id = OLD.produit_id AND p.visible
      AND NOT EXISTS (SELECT 1 FROM public.produit_photos ph WHERE ph.produit_id = OLD.produit_id);
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION public.produit_photos_derniere() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER produit_photos_derniere AFTER DELETE ON public.produit_photos
  FOR EACH ROW EXECUTE FUNCTION public.produit_photos_derniere();

-- Stock et photos des produits : écrits seulement par les fonctions réservées au serveur.
DROP POLICY produit_stocks_ajout_admin ON public.produit_stocks;
DROP POLICY produit_stocks_modif_admin ON public.produit_stocks;
DROP POLICY produit_stocks_suppr_admin ON public.produit_stocks;
DROP POLICY produit_photos_ajout_admin ON public.produit_photos;
DROP POLICY produit_photos_modif_admin ON public.produit_photos;
DROP POLICY produit_photos_suppr_admin ON public.produit_photos;
REVOKE INSERT, UPDATE, DELETE ON public.produit_stocks, public.produit_photos FROM anon, authenticated;

CREATE FUNCTION interne.stock_lignes_valides(p_lignes jsonb, p_tailles text[]) RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT COALESCE(jsonb_typeof(p_lignes), '') = 'array' AND jsonb_array_length(p_lignes) <= 60
    AND NOT EXISTS (SELECT 1 FROM jsonb_to_recordset(p_lignes) AS l(taille text, attendu integer, nouveau integer)
      WHERE l.taille IS NULL OR NOT (l.taille = ANY (p_tailles)) OR l.attendu IS NULL OR l.attendu < 0
        OR l.nouveau IS NULL OR l.nouveau NOT BETWEEN 0 AND 999)
    AND NOT EXISTS (SELECT 1 FROM jsonb_to_recordset(p_lignes) AS l(taille text) GROUP BY l.taille HAVING count(*) > 1)
$$;
REVOKE ALL ON FUNCTION interne.stock_lignes_valides(jsonb, text[]) FROM PUBLIC, anon, authenticated;

-- Tailles dont le stock a changé depuis que le panel l'a lu.
CREATE FUNCTION interne.stock_conflits(p_produit uuid, p_lignes jsonb) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_agg(jsonb_build_object('taille', l.taille, 'attendu', l.attendu, 'actuel', COALESCE(s.quantite, 0), 'voulu', l.nouveau) ORDER BY l.taille)
  FROM jsonb_to_recordset(p_lignes) AS l(taille text, attendu integer, nouveau integer)
  LEFT JOIN public.produit_stocks s ON s.produit_id = p_produit AND s.taille = l.taille
  WHERE COALESCE(s.quantite, 0) <> l.attendu AND COALESCE(s.quantite, 0) <> l.nouveau
$$;
REVOKE ALL ON FUNCTION interne.stock_conflits(uuid, jsonb) FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.stock_enregistrer(p_admin uuid, p_produit uuid, p_lignes jsonb)
RETURNS TABLE(etat text, detail jsonb)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_tailles text[]; v_conflits jsonb;
BEGIN
  IF p_admin IS NULL OR NOT EXISTS (SELECT 1 FROM public.admins a WHERE a.user_id = p_admin) THEN
    RETURN QUERY SELECT 'interdit'::text, NULL::jsonb; RETURN;
  END IF;
  SELECT c.tailles INTO v_tailles FROM public.produits p JOIN public.categories c ON c.id = p.categorie_id
    WHERE p.id = p_produit FOR UPDATE OF p;
  IF NOT FOUND THEN RETURN QUERY SELECT 'absent'::text, NULL::jsonb; RETURN; END IF;
  IF NOT interne.stock_lignes_valides(p_lignes, v_tailles) THEN RETURN QUERY SELECT 'invalide'::text, NULL::jsonb; RETURN; END IF;
  PERFORM s.id FROM public.produit_stocks s WHERE s.produit_id = p_produit ORDER BY s.id FOR UPDATE;
  v_conflits := interne.stock_conflits(p_produit, p_lignes);
  IF v_conflits IS NOT NULL THEN RETURN QUERY SELECT 'conflit'::text, v_conflits; RETURN; END IF;
  INSERT INTO public.produit_stocks (produit_id, taille, quantite)
    SELECT p_produit, l.taille, l.nouveau FROM jsonb_to_recordset(p_lignes) AS l(taille text, nouveau integer)
    ON CONFLICT (produit_id, taille) DO UPDATE SET quantite = EXCLUDED.quantite;
  RETURN QUERY SELECT 'ok'::text, COALESCE((SELECT jsonb_object_agg(s.taille, s.quantite) FROM public.produit_stocks s WHERE s.produit_id = p_produit), '{}'::jsonb);
END $$;

CREATE FUNCTION public.produit_enregistrer(p_admin uuid, p_id uuid, p_champs jsonb, p_photos jsonb, p_stocks jsonb, p_retirer_tailles boolean)
RETURNS TABLE(etat text, id uuid, detail jsonb)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
#variable_conflict use_column
DECLARE
  v_cat public.categories%ROWTYPE;
  v_id uuid := p_id;
  v_nom text := btrim(COALESCE(p_champs->>'nom', ''));
  v_prix integer := (p_champs->>'prix_centimes')::integer;
  v_modele text := NULLIF(btrim(COALESCE(p_champs->>'modele', '')), '');
  v_conseil text := NULLIF(btrim(COALESCE(p_champs->>'conseil_pointure', '')), '');
  v_voulu boolean := COALESCE((p_champs->>'visible')::boolean, false);
  v_conflits jsonb; v_hors jsonb; v_retirees jsonb; v_manque jsonb; v_visible boolean;
BEGIN
  IF p_admin IS NULL OR NOT EXISTS (SELECT 1 FROM public.admins a WHERE a.user_id = p_admin) THEN
    RETURN QUERY SELECT 'interdit'::text, NULL::uuid, NULL::jsonb; RETURN;
  END IF;
  SELECT * INTO v_cat FROM public.categories c WHERE c.id = (p_champs->>'categorie_id')::uuid;
  IF NOT FOUND OR char_length(v_nom) NOT BETWEEN 1 AND 60 OR v_prix IS NULL OR v_prix NOT BETWEEN 0 AND 99999999
    OR char_length(COALESCE(v_modele, '')) > 40 OR char_length(COALESCE(v_conseil, '')) > 120
    OR COALESCE(jsonb_typeof(p_photos), '') <> 'array' OR jsonb_array_length(p_photos) > 12
    OR EXISTS (SELECT 1 FROM jsonb_array_elements(p_photos) e
               WHERE COALESCE(e->>'chemin', '') !~ '^[0-9a-f]{32}n?$' OR COALESCE(e->>'affichage', '') NOT IN ('remplir', 'entiere'))
    OR EXISTS (SELECT 1 FROM jsonb_array_elements(p_photos) e GROUP BY e->>'chemin' HAVING count(*) > 1)
    OR NOT interne.stock_lignes_valides(p_stocks, v_cat.tailles)
  THEN RETURN QUERY SELECT 'invalide'::text, NULL::uuid, NULL::jsonb; RETURN; END IF;

  IF v_id IS NOT NULL THEN
    PERFORM 1 FROM public.produits p WHERE p.id = v_id FOR UPDATE;
    IF NOT FOUND THEN RETURN QUERY SELECT 'absent'::text, NULL::uuid, NULL::jsonb; RETURN; END IF;
    PERFORM s.id FROM public.produit_stocks s WHERE s.produit_id = v_id ORDER BY s.id FOR UPDATE;
    v_conflits := interne.stock_conflits(v_id, p_stocks);
    IF v_conflits IS NOT NULL THEN RETURN QUERY SELECT 'conflit'::text, v_id, v_conflits; RETURN; END IF;
    -- Du stock dans des tailles que la nouvelle catégorie ne propose pas : jamais retiré sans accord.
    SELECT jsonb_agg(jsonb_build_object('taille', s.taille, 'quantite', s.quantite) ORDER BY s.taille) INTO v_hors
      FROM public.produit_stocks s WHERE s.produit_id = v_id AND s.quantite > 0 AND NOT (s.taille = ANY (v_cat.tailles));
    IF v_hors IS NOT NULL AND NOT COALESCE(p_retirer_tailles, false) THEN
      RETURN QUERY SELECT 'categorie'::text, v_id, v_hors; RETURN;
    END IF;
    DELETE FROM public.produit_stocks s WHERE s.produit_id = v_id AND NOT (s.taille = ANY (v_cat.tailles));
    UPDATE public.produits p SET nom = v_nom, categorie_id = v_cat.id, modele = v_modele, prix_centimes = v_prix,
        conseil_pointure = v_conseil, visible = false
      WHERE p.id = v_id;
  ELSE
    INSERT INTO public.produits (reference, nom, categorie_id, modele, prix_centimes, conseil_pointure, visible, ordre)
      VALUES ('', v_nom, v_cat.id, v_modele, v_prix, v_conseil, false,
        COALESCE((SELECT max(p.ordre) FROM public.produits p WHERE p.categorie_id = v_cat.id), 0) + 1)
      RETURNING produits.id INTO v_id;
  END IF;

  SELECT jsonb_agg(ph.chemin) INTO v_retirees FROM public.produit_photos ph
    WHERE ph.produit_id = v_id AND ph.chemin NOT IN (SELECT e->>'chemin' FROM jsonb_array_elements(p_photos) e);
  DELETE FROM public.produit_photos ph
    WHERE ph.produit_id = v_id AND ph.chemin NOT IN (SELECT e->>'chemin' FROM jsonb_array_elements(p_photos) e);
  UPDATE public.produit_photos ph SET ordre = (x.rang - 1)::integer, affichage = x.v->>'affichage'
    FROM jsonb_array_elements(p_photos) WITH ORDINALITY AS x(v, rang)
    WHERE ph.produit_id = v_id AND ph.chemin = x.v->>'chemin';
  INSERT INTO public.produit_photos (produit_id, chemin, ordre, affichage)
    SELECT v_id, x.v->>'chemin', (x.rang - 1)::integer, x.v->>'affichage'
    FROM jsonb_array_elements(p_photos) WITH ORDINALITY AS x(v, rang)
    WHERE NOT EXISTS (SELECT 1 FROM public.produit_photos ph WHERE ph.produit_id = v_id AND ph.chemin = x.v->>'chemin');

  INSERT INTO public.produit_stocks (produit_id, taille, quantite)
    SELECT v_id, l.taille, l.nouveau FROM jsonb_to_recordset(p_stocks) AS l(taille text, nouveau integer)
    ON CONFLICT (produit_id, taille) DO UPDATE SET quantite = EXCLUDED.quantite;

  v_manque := '[]'::jsonb;
  IF jsonb_array_length(p_photos) = 0 THEN v_manque := v_manque || '"photo"'::jsonb; END IF;
  IF v_prix <= 0 THEN v_manque := v_manque || '"prix"'::jsonb; END IF;
  v_visible := v_voulu AND jsonb_array_length(v_manque) = 0;
  IF v_visible THEN UPDATE public.produits p SET visible = true WHERE p.id = v_id; END IF;

  RETURN QUERY SELECT 'ok'::text, v_id, jsonb_build_object('visible', v_visible, 'manque', v_manque, 'retirees', COALESCE(v_retirees, '[]'::jsonb));
END $$;

CREATE FUNCTION public.produits_lot(p_admin uuid, p_action text, p_lignes jsonb)
RETURNS TABLE(etat text, detail jsonb)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_ids uuid[]; v_detail jsonb; v_n integer;
BEGIN
  IF p_admin IS NULL OR NOT EXISTS (SELECT 1 FROM public.admins a WHERE a.user_id = p_admin) THEN
    RETURN QUERY SELECT 'interdit'::text, NULL::jsonb; RETURN;
  END IF;
  IF COALESCE(jsonb_typeof(p_lignes), '') <> 'array' OR jsonb_array_length(p_lignes) NOT BETWEEN 1 AND 200
    OR p_action NOT IN ('cacher', 'afficher', 'prix') THEN
    RETURN QUERY SELECT 'invalide'::text, NULL::jsonb; RETURN;
  END IF;
  SELECT array_agg(DISTINCT l.id) INTO v_ids FROM jsonb_to_recordset(p_lignes) AS l(id uuid);
  IF v_ids IS NULL OR cardinality(v_ids) <> jsonb_array_length(p_lignes) OR array_position(v_ids, NULL) IS NOT NULL THEN
    RETURN QUERY SELECT 'invalide'::text, NULL::jsonb; RETURN;
  END IF;
  PERFORM p.id FROM public.produits p WHERE p.id = ANY (v_ids) ORDER BY p.id FOR UPDATE;
  SELECT count(*) INTO v_n FROM public.produits p WHERE p.id = ANY (v_ids);
  IF v_n <> cardinality(v_ids) THEN RETURN QUERY SELECT 'absent'::text, NULL::jsonb; RETURN; END IF;

  IF p_action = 'cacher' THEN
    UPDATE public.produits p SET visible = false WHERE p.id = ANY (v_ids) AND p.visible;
  ELSIF p_action = 'afficher' THEN
    SELECT jsonb_agg(jsonb_build_object('nom', p.nom, 'reference', p.reference) ORDER BY p.reference) INTO v_detail
      FROM public.produits p WHERE p.id = ANY (v_ids)
        AND (p.prix_centimes <= 0 OR btrim(p.nom) = '' OR NOT EXISTS (SELECT 1 FROM public.produit_photos ph WHERE ph.produit_id = p.id));
    IF v_detail IS NOT NULL THEN RETURN QUERY SELECT 'incomplet'::text, v_detail; RETURN; END IF;
    UPDATE public.produits p SET visible = true WHERE p.id = ANY (v_ids) AND NOT p.visible;
  ELSE
    IF EXISTS (SELECT 1 FROM jsonb_to_recordset(p_lignes) AS l(ancien integer, nouveau integer)
               WHERE l.ancien IS NULL OR l.nouveau IS NULL OR l.nouveau NOT BETWEEN 1 AND 99999999) THEN
      RETURN QUERY SELECT 'invalide'::text, NULL::jsonb; RETURN;
    END IF;
    SELECT jsonb_agg(jsonb_build_object('nom', p.nom, 'reference', p.reference) ORDER BY p.reference) INTO v_detail
      FROM jsonb_to_recordset(p_lignes) AS l(id uuid, ancien integer)
      JOIN public.produits p ON p.id = l.id WHERE p.prix_centimes <> l.ancien;
    IF v_detail IS NOT NULL THEN RETURN QUERY SELECT 'change'::text, v_detail; RETURN; END IF;
    UPDATE public.produits p SET prix_centimes = l.nouveau
      FROM jsonb_to_recordset(p_lignes) AS l(id uuid, nouveau integer) WHERE p.id = l.id;
  END IF;
  RETURN QUERY SELECT 'ok'::text, to_jsonb(cardinality(v_ids));
END $$;

CREATE FUNCTION public.produit_supprimer(p_admin uuid, p_id uuid)
RETURNS TABLE(etat text, chemins text[])
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_chemins text[];
BEGIN
  IF p_admin IS NULL OR NOT EXISTS (SELECT 1 FROM public.admins a WHERE a.user_id = p_admin) THEN
    RETURN QUERY SELECT 'interdit'::text, NULL::text[]; RETURN;
  END IF;
  SELECT COALESCE(array_agg(ph.chemin), '{}') INTO v_chemins FROM public.produit_photos ph WHERE ph.produit_id = p_id;
  DELETE FROM public.produits p WHERE p.id = p_id;
  IF NOT FOUND THEN RETURN QUERY SELECT 'absent'::text, NULL::text[]; RETURN; END IF;
  RETURN QUERY SELECT 'ok'::text, v_chemins;
END $$;

REVOKE ALL ON FUNCTION public.stock_enregistrer(uuid, uuid, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.produit_enregistrer(uuid, uuid, jsonb, jsonb, jsonb, boolean) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.produits_lot(uuid, text, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.produit_supprimer(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.stock_enregistrer(uuid, uuid, jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.produit_enregistrer(uuid, uuid, jsonb, jsonb, jsonb, boolean) TO service_role;
GRANT EXECUTE ON FUNCTION public.produits_lot(uuid, text, jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.produit_supprimer(uuid, uuid) TO service_role;

-- Un fichier photo encore utilisé (produit, bulle, commande, réglages) ne se supprime pas.
CREATE FUNCTION interne.photo_utilisee(p_nom text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM (
      SELECT a.photo AS c FROM public.commande_articles a
      UNION ALL SELECT ph.chemin FROM public.produit_photos ph
      UNION ALL SELECT b.chemin FROM public.bulle_photos b
      UNION ALL SELECT r.photo_fermeture FROM public.reglages r
      UNION ALL SELECT ap.logo FROM public.apparence ap
      UNION ALL SELECT ap.icone FROM public.apparence ap
      UNION ALL SELECT ap.image_partage FROM public.apparence ap
    ) u
    WHERE u.c IS NOT NULL AND u.c <> '' AND left(p_nom, char_length(u.c)) = u.c
      AND substr(p_nom, char_length(u.c) + 1, 1) IN ('_', '.')
  )
$$;
REVOKE ALL ON FUNCTION interne.photo_utilisee(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION interne.photo_utilisee(text) TO authenticated, service_role;

DROP POLICY photos_suppr_admin ON storage.objects;
CREATE POLICY photos_suppr_admin ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'photos' AND (SELECT interne.est_admin()) AND NOT interne.photo_utilisee(name));
DROP FUNCTION interne.photo_dans_commande(text);

-- Photos d'origine : espace réservé à l'admin, jamais servi au public.
CREATE POLICY originaux_lecture_admin ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'originaux' AND (SELECT interne.est_admin()));
CREATE POLICY originaux_ajout_admin ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'originaux' AND (SELECT interne.est_admin()));
CREATE POLICY originaux_suppr_admin ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'originaux' AND (SELECT interne.est_admin()) AND NOT interne.photo_utilisee(name));