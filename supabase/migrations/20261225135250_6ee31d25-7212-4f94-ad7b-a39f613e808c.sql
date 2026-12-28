ALTER TABLE public.commandes
  ADD COLUMN IF NOT EXISTS packs_regles jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS version integer NOT NULL DEFAULT 1;

CREATE INDEX IF NOT EXISTS commandes_statut_cree_le_idx ON public.commandes (statut, cree_le DESC);
CREATE INDEX IF NOT EXISTS commande_articles_commande_id_idx ON public.commande_articles (commande_id);
CREATE INDEX IF NOT EXISTS commande_articles_produit_id_idx ON public.commande_articles (produit_id);

-- Les commandes ne s'écrivent plus que par les fonctions ci-dessous, appelées par le serveur.
DROP POLICY IF EXISTS commandes_modif_admin ON public.commandes;
DROP POLICY IF EXISTS commandes_suppr_admin ON public.commandes;
DROP POLICY IF EXISTS commande_articles_modif_admin ON public.commande_articles;
DROP POLICY IF EXISTS commande_articles_suppr_admin ON public.commande_articles;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.commandes, public.commande_articles FROM anon, authenticated;

-- La création garde aussi les règles de tous les packs actifs du moment.
DO $m$
DECLARE d text;
BEGIN
  SELECT pg_get_functiondef('public.creer_commande(text,text,jsonb,jsonb,text)'::regprocedure) INTO d;
  IF d NOT LIKE '%packs_regles%' THEN
    d := replace(d, 'sous_total, remise_pack, pack_copie, code,', 'sous_total, remise_pack, pack_copie, packs_regles, code,');
    d := replace(d, $a$p_commande->'pack_copie',v_code$a$, $b$p_commande->'pack_copie',COALESCE(p_commande->'packs_regles','[]'::jsonb),v_code$b$);
    IF d NOT LIKE '%pack_copie, packs_regles, code,%' OR d NOT LIKE '%COALESCE(p_commande->''packs_regles''%' THEN
      RAISE EXCEPTION 'creer_commande : texte inattendu';
    END IF;
    EXECUTE d;
  END IF;
END $m$;

-- Baisse (delta > 0) ou rend (delta < 0) du stock, tout ou rien. Renvoie la liste de ce qui manque, sinon NULL.
CREATE OR REPLACE FUNCTION interne.appliquer_stock(p_deltas jsonb)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $f$
DECLARE v_manques jsonb;
BEGIN
  IF p_deltas IS NULL OR jsonb_array_length(p_deltas) = 0 THEN RETURN NULL; END IF;
  PERFORM s.id FROM public.produit_stocks s
    WHERE s.produit_id IN (SELECT d.produit_id FROM jsonb_to_recordset(p_deltas) AS d(produit_id uuid))
    ORDER BY s.id FOR UPDATE;
  SELECT jsonb_agg(jsonb_build_object('nom', d.nom, 'taille', d.taille, 'demande', d.delta, 'stock', COALESCE(s.quantite, 0)) ORDER BY d.nom, d.taille)
    INTO v_manques
    FROM jsonb_to_recordset(p_deltas) AS d(produit_id uuid, taille text, delta integer, nom text)
    LEFT JOIN public.produit_stocks s ON s.produit_id = d.produit_id AND s.taille = d.taille
    WHERE d.delta > 0 AND COALESCE(s.quantite, 0) < d.delta;
  IF v_manques IS NOT NULL THEN RETURN v_manques; END IF;
  UPDATE public.produit_stocks s SET quantite = s.quantite - d.delta
    FROM jsonb_to_recordset(p_deltas) AS d(produit_id uuid, taille text, delta integer)
    WHERE s.produit_id = d.produit_id AND s.taille = d.taille AND d.delta <> 0;
  -- Retour d'une taille dont la ligne de stock a disparu : recréée si la catégorie la propose encore.
  INSERT INTO public.produit_stocks (produit_id, taille, quantite)
    SELECT d.produit_id, d.taille, -d.delta
    FROM jsonb_to_recordset(p_deltas) AS d(produit_id uuid, taille text, delta integer)
    JOIN public.produits p ON p.id = d.produit_id
    JOIN public.categories c ON c.id = p.categorie_id AND d.taille = ANY (c.tailles)
    WHERE d.delta < 0
      AND NOT EXISTS (SELECT 1 FROM public.produit_stocks s WHERE s.produit_id = d.produit_id AND s.taille = d.taille);
  RETURN NULL;
END $f$;
REVOKE ALL ON FUNCTION interne.appliquer_stock(jsonb) FROM PUBLIC, anon, authenticated;

-- Les seuls changements de statut possibles. Tout le reste est refusé.
CREATE OR REPLACE FUNCTION public.commande_statut(p_admin uuid, p_id uuid, p_action text)
RETURNS TABLE(etat text, nouveau_statut text, manques jsonb)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $f$
DECLARE
  v public.commandes%ROWTYPE;
  v_de text; v_vers text; v_signe integer := 0;
  v_deltas jsonb; v_manques jsonb;
BEGIN
  IF p_admin IS NULL OR NOT EXISTS (SELECT 1 FROM public.admins a WHERE a.user_id = p_admin) THEN
    RETURN QUERY SELECT 'interdit'::text, NULL::text, NULL::jsonb; RETURN;
  END IF;
  SELECT * INTO v FROM public.commandes c WHERE c.id = p_id FOR UPDATE;
  IF NOT FOUND THEN RETURN QUERY SELECT 'absente'::text, NULL::text, NULL::jsonb; RETURN; END IF;
  IF p_action = 'valider' THEN v_de := 'a_valider'; v_vers := 'validee'; v_signe := 1;
  ELSIF p_action = 'refuser' THEN v_de := 'a_valider'; v_vers := 'refusee';
  ELSIF p_action = 'livrer' THEN v_de := 'validee'; v_vers := 'livree';
  ELSIF p_action = 'annuler' THEN v_de := 'validee'; v_vers := 'annulee'; v_signe := -1;
  ELSIF p_action = 'devalider' THEN v_de := 'validee'; v_vers := 'a_valider'; v_signe := -1;
  ELSE RETURN QUERY SELECT 'refuse'::text, v.statut, NULL::jsonb; RETURN;
  END IF;
  IF v.statut <> v_de THEN
    RETURN QUERY SELECT CASE WHEN v.statut = v_vers THEN 'deja' ELSE 'refuse' END, v.statut, NULL::jsonb; RETURN;
  END IF;
  -- « Annuler » juste après « Valider » : seulement dans les secondes qui suivent.
  IF p_action = 'devalider' AND (v.validee_le IS NULL OR v.validee_le < now() - interval '30 seconds') THEN
    RETURN QUERY SELECT 'tard'::text, v.statut, NULL::jsonb; RETURN;
  END IF;
  IF v_signe <> 0 THEN
    SELECT jsonb_agg(jsonb_build_object('produit_id', g.produit_id, 'taille', g.taille, 'delta', g.q * v_signe, 'nom', g.nom))
      INTO v_deltas
      FROM (SELECT a.produit_id, a.taille, min(a.nom) AS nom, sum(a.quantite)::integer AS q
            FROM public.commande_articles a WHERE a.commande_id = p_id
            GROUP BY a.produit_id, a.taille, CASE WHEN a.produit_id IS NULL THEN a.id END) g;
    v_manques := interne.appliquer_stock(v_deltas);
    IF v_manques IS NOT NULL THEN RETURN QUERY SELECT 'stock'::text, v.statut, v_manques; RETURN; END IF;
  END IF;
  IF p_action IN ('refuser', 'annuler') AND COALESCE(v.code, '') <> '' THEN
    UPDATE public.codes_promo cp SET utilisations = GREATEST(cp.utilisations - 1, 0) WHERE cp.code = v.code;
  END IF;
  UPDATE public.commandes c SET statut = v_vers,
      validee_le = CASE WHEN p_action = 'valider' THEN now() WHEN p_action = 'devalider' THEN NULL ELSE c.validee_le END,
      version = c.version + 1
    WHERE c.id = p_id;
  RETURN QUERY SELECT 'ok'::text, v_vers, NULL::jsonb;
END $f$;

-- Remplace les articles d'une commande à valider ou validée. Les prix viennent de la base, jamais de l'appel.
CREATE OR REPLACE FUNCTION public.commande_modifier(p_admin uuid, p_id uuid, p_version integer, p_articles jsonb, p_calcul jsonb)
RETURNS TABLE(etat text, manques jsonb)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $f$
DECLARE
  v public.commandes%ROWTYPE;
  v_lignes jsonb; v_deltas jsonb; v_manques jsonb;
  v_sous integer; v_remise_pack integer; v_remise_code integer;
BEGIN
  IF p_admin IS NULL OR NOT EXISTS (SELECT 1 FROM public.admins a WHERE a.user_id = p_admin) THEN
    RETURN QUERY SELECT 'interdit'::text, NULL::jsonb; RETURN;
  END IF;
  SELECT * INTO v FROM public.commandes c WHERE c.id = p_id FOR UPDATE;
  IF NOT FOUND THEN RETURN QUERY SELECT 'absente'::text, NULL::jsonb; RETURN; END IF;
  IF v.statut NOT IN ('a_valider', 'validee') THEN RETURN QUERY SELECT 'refuse'::text, NULL::jsonb; RETURN; END IF;
  IF v.version IS DISTINCT FROM p_version THEN RETURN QUERY SELECT 'conflit'::text, NULL::jsonb; RETURN; END IF;
  IF COALESCE(jsonb_typeof(p_articles), '') <> 'array' OR jsonb_array_length(p_articles) NOT BETWEEN 1 AND 60 THEN
    RETURN QUERY SELECT 'invalide'::text, NULL::jsonb; RETURN;
  END IF;

  SELECT jsonb_agg(jsonb_build_object(
      'produit_id', CASE WHEN a.id IS NOT NULL THEN a.produit_id ELSE p.id END,
      'nom', CASE WHEN a.id IS NOT NULL THEN a.nom ELSE p.nom END,
      'reference', CASE WHEN a.id IS NOT NULL THEN a.reference ELSE p.reference END,
      'taille', x.taille,
      -- Un article déjà dans la commande garde son prix ; un nouvel article prend le prix du moment.
      'prix_centimes', CASE WHEN a.id IS NOT NULL THEN a.prix_centimes ELSE COALESCE(meme.prix_centimes, p.prix_centimes) END,
      'quantite', x.quantite,
      'photo', CASE WHEN a.id IS NOT NULL THEN a.photo ELSE ph.chemin END,
      'ordre', x.ordre,
      'valable', COALESCE(
        x.quantite BETWEEN 1 AND 99 AND char_length(x.taille) BETWEEN 1 AND 10 AND x.ordre IS NOT NULL AND
        CASE WHEN x.ligne_id IS NOT NULL
          THEN a.id IS NOT NULL AND (x.taille = a.taille OR (p.id IS NOT NULL AND x.taille = ANY (c.tailles)))
          ELSE p.id IS NOT NULL AND x.taille = ANY (c.tailles) END, false)
    ) ORDER BY x.ordre)
    INTO v_lignes
    FROM jsonb_to_recordset(p_articles) AS x(ligne_id uuid, produit_id uuid, taille text, quantite integer, ordre integer)
    LEFT JOIN public.commande_articles a ON a.id = x.ligne_id AND a.commande_id = p_id
    LEFT JOIN public.produits p ON p.id = CASE WHEN x.ligne_id IS NOT NULL THEN a.produit_id ELSE x.produit_id END
    LEFT JOIN public.categories c ON c.id = p.categorie_id
    LEFT JOIN LATERAL (SELECT e.prix_centimes FROM public.commande_articles e
        WHERE e.commande_id = p_id AND e.produit_id = x.produit_id ORDER BY e.ordre, e.id LIMIT 1) meme ON x.ligne_id IS NULL
    LEFT JOIN LATERAL (SELECT f.chemin FROM public.produit_photos f
        WHERE f.produit_id = p.id ORDER BY f.ordre, f.id LIMIT 1) ph ON true;

  IF EXISTS (SELECT 1 FROM jsonb_to_recordset(v_lignes) AS l(valable boolean) WHERE NOT l.valable)
    OR EXISTS (SELECT 1 FROM jsonb_to_recordset(p_articles) AS x(ligne_id uuid)
               WHERE x.ligne_id IS NOT NULL GROUP BY x.ligne_id HAVING count(*) > 1)
    OR EXISTS (SELECT 1 FROM jsonb_to_recordset(v_lignes) AS l(produit_id uuid, taille text)
               WHERE l.produit_id IS NOT NULL GROUP BY l.produit_id, l.taille HAVING count(*) > 1)
  THEN RETURN QUERY SELECT 'invalide'::text, NULL::jsonb; RETURN; END IF;

  SELECT sum(l.prix_centimes * l.quantite)::integer INTO v_sous
    FROM jsonb_to_recordset(v_lignes) AS l(prix_centimes integer, quantite integer);
  IF v_sous IS DISTINCT FROM (p_calcul->>'sous_total')::integer THEN
    RETURN QUERY SELECT 'change'::text, NULL::jsonb; RETURN;
  END IF;
  v_remise_pack := (p_calcul->>'remise_pack')::integer;
  v_remise_code := (p_calcul->>'remise_code')::integer;
  IF v_remise_pack IS NULL OR v_remise_code IS NULL OR v_remise_pack < 0 OR v_remise_code < 0
    OR v_remise_pack + v_remise_code > v_sous
    OR COALESCE(jsonb_typeof(p_calcul->'pack_copie'), '') <> 'array'
    OR (v_remise_code > 0 AND COALESCE(jsonb_typeof(v.code_copie), '') <> 'object')
  THEN RETURN QUERY SELECT 'invalide'::text, NULL::jsonb; RETURN; END IF;

  -- Commande validée : le stock suit la différence, tout ou rien.
  IF v.statut = 'validee' THEN
    SELECT jsonb_agg(jsonb_build_object('produit_id', d.produit_id, 'taille', d.taille, 'delta', d.delta, 'nom', d.nom))
      INTO v_deltas
      FROM (
        SELECT COALESCE(n.produit_id, o.produit_id) AS produit_id, COALESCE(n.taille, o.taille) AS taille,
               COALESCE(n.q, 0) - COALESCE(o.q, 0) AS delta, COALESCE(n.nom, o.nom) AS nom
        FROM (SELECT a.produit_id, a.taille, sum(a.quantite)::integer AS q, min(a.nom) AS nom
              FROM public.commande_articles a WHERE a.commande_id = p_id AND a.produit_id IS NOT NULL
              GROUP BY a.produit_id, a.taille) o
        FULL JOIN (SELECT l.produit_id, l.taille, sum(l.quantite)::integer AS q, min(l.nom) AS nom
              FROM jsonb_to_recordset(v_lignes) AS l(produit_id uuid, taille text, quantite integer, nom text)
              WHERE l.produit_id IS NOT NULL GROUP BY l.produit_id, l.taille) n
          ON n.produit_id = o.produit_id AND n.taille = o.taille
      ) d WHERE d.delta <> 0;
    v_manques := interne.appliquer_stock(v_deltas);
    IF v_manques IS NOT NULL THEN RETURN QUERY SELECT 'stock'::text, v_manques; RETURN; END IF;
  END IF;

  DELETE FROM public.commande_articles a WHERE a.commande_id = p_id;
  INSERT INTO public.commande_articles (commande_id, produit_id, nom, reference, taille, prix_centimes, quantite, photo, ordre)
    SELECT p_id, l.produit_id, l.nom, l.reference, l.taille, l.prix_centimes, l.quantite, l.photo, l.ordre
    FROM jsonb_to_recordset(v_lignes) AS l(produit_id uuid, nom text, reference text, taille text, prix_centimes integer, quantite integer, photo text, ordre integer);
  UPDATE public.commandes c SET sous_total = v_sous, remise_pack = v_remise_pack, pack_copie = p_calcul->'pack_copie',
      remise_code = v_remise_code, total = v_sous - v_remise_pack - v_remise_code, version = c.version + 1
    WHERE c.id = p_id;
  RETURN QUERY SELECT 'ok'::text, NULL::jsonb;
END $f$;

-- Suppression définitive, à la main. Le stock ne change jamais. Renvoie le nombre effacé, -1 si le compte n'est pas admin.
CREATE OR REPLACE FUNCTION public.commandes_supprimer(p_admin uuid, p_ids uuid[])
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $f$
DECLARE v_n integer;
BEGIN
  IF p_admin IS NULL OR NOT EXISTS (SELECT 1 FROM public.admins a WHERE a.user_id = p_admin) THEN RETURN -1; END IF;
  IF p_ids IS NULL OR cardinality(p_ids) NOT BETWEEN 1 AND 200 THEN RETURN 0; END IF;
  DELETE FROM public.commandes c WHERE c.id = ANY (p_ids);
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RETURN v_n;
END $f$;

REVOKE ALL ON FUNCTION public.commande_statut(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.commande_modifier(uuid, uuid, integer, jsonb, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.commandes_supprimer(uuid, uuid[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.commande_statut(uuid, uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.commande_modifier(uuid, uuid, integer, jsonb, jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.commandes_supprimer(uuid, uuid[]) TO service_role;

-- Le panel ouvert est prévenu d'une nouvelle commande (seul un admin reçoit le signal, selon les droits de lecture).
DO $m$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime')
    AND NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'commandes')
  THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.commandes;
  END IF;
END $m$;