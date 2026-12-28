ALTER TABLE public.bulles ADD COLUMN reglages_visuels jsonb NOT NULL DEFAULT '{}'::jsonb
  CHECK (jsonb_typeof(reglages_visuels) = 'object' AND pg_column_size(reglages_visuels) <= 32768);
CREATE OR REPLACE FUNCTION public.bulle_photos_maximum() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
DECLARE v_nombre integer;
BEGIN
  PERFORM 1 FROM public.bulles WHERE id=NEW.bulle_id FOR UPDATE;
  SELECT count(*) INTO v_nombre FROM public.bulle_photos WHERE bulle_id=NEW.bulle_id AND id<>NEW.id;
  IF v_nombre>=6 THEN RAISE EXCEPTION 'Six objets maximum par bulle'; END IF;
  RETURN NEW;
END $f$;
CREATE FUNCTION public.accueil_enregistrer(p_admin uuid, p_bulles jsonb, p_packs jsonb, p_supprimees uuid[])
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $f$
DECLARE b jsonb; p jsonb; photo jsonb; ligne jsonb; identifiant uuid; rang integer; chemin text; ext text; taille text;
BEGIN
  IF p_admin IS NULL OR NOT EXISTS(SELECT 1 FROM public.admins WHERE user_id=p_admin) THEN RETURN 'interdit'; END IF;
  IF jsonb_typeof(p_bulles)<>'array' OR jsonb_typeof(p_packs)<>'array' OR jsonb_array_length(p_bulles)>100 OR jsonb_array_length(p_packs)>100 OR cardinality(p_supprimees)>100 THEN RETURN 'invalide'; END IF;
  IF EXISTS(SELECT 1 FROM public.bulles WHERE id=ANY(p_supprimees) AND type<>'promo') THEN RETURN 'invalide'; END IF;
  PERFORM id FROM public.bulles WHERE id IN (SELECT (v->>'id')::uuid FROM jsonb_array_elements(p_bulles) v) OR id=ANY(p_supprimees) ORDER BY id FOR UPDATE;
  FOR p IN SELECT value FROM jsonb_array_elements(p_packs) LOOP
    identifiant:=(p->>'id')::uuid;
    IF jsonb_typeof(p->'lignes')<>'array' OR jsonb_array_length(p->'lignes')>50 THEN RAISE EXCEPTION 'Contenu du pack invalide'; END IF;
    INSERT INTO public.packs(id,nom,accroche,prix_centimes,actif,debut,fin,afficher_bulle,afficher_panier,ordre)
    VALUES(identifiant,p->>'nom',p->>'accroche',(p->>'prix_centimes')::integer,(p->>'actif')::boolean,NULLIF(p->>'debut','')::timestamptz,NULLIF(p->>'fin','')::timestamptz,(p->>'afficher_bulle')::boolean,(p->>'afficher_panier')::boolean,(p->>'ordre')::integer)
    ON CONFLICT(id) DO UPDATE SET nom=EXCLUDED.nom,accroche=EXCLUDED.accroche,prix_centimes=EXCLUDED.prix_centimes,actif=EXCLUDED.actif,debut=EXCLUDED.debut,fin=EXCLUDED.fin,afficher_bulle=EXCLUDED.afficher_bulle,afficher_panier=EXCLUDED.afficher_panier;
    DELETE FROM public.pack_lignes WHERE pack_id=identifiant;
    rang:=0;
    FOR ligne IN SELECT value FROM jsonb_array_elements(p->'lignes') LOOP
      INSERT INTO public.pack_lignes(pack_id,categorie_id,quantite,produits_autorises,ordre)
      VALUES(identifiant,(ligne->>'categorie_id')::uuid,(ligne->>'quantite')::integer,ARRAY(SELECT jsonb_array_elements_text(ligne->'produits_autorises'))::uuid[],rang);
      rang:=rang+1;
    END LOOP;
  END LOOP;
  FOR b IN SELECT value FROM jsonb_array_elements(p_bulles) LOOP
    identifiant:=(b->>'id')::uuid;
    IF jsonb_typeof(b->'photos')<>'array' OR jsonb_array_length(b->'photos')>6 THEN RAISE EXCEPTION 'Six objets maximum'; END IF;
    INSERT INTO public.bulles(id,type,pack_id,categorie_id,titre,titre_nl,titre_en,sous_titre,sous_titre_nl,sous_titre_en,prix_centimes,couleur,type_photo,lien,actif,ordre,reglages_visuels)
    VALUES(identifiant,b->>'type',NULLIF(b->>'pack_id','')::uuid,NULLIF(b->>'categorie_id','')::uuid,COALESCE(NULLIF(b->>'titre',''),' '),b->>'titre_nl',b->>'titre_en',b->>'sous_titre',b->>'sous_titre_nl',b->>'sous_titre_en',(b->>'prix_centimes')::integer,b->>'couleur',b->>'type_photo',b->>'lien',(b->>'actif')::boolean,(b->>'ordre')::integer,COALESCE(b->'reglages_visuels','{}'::jsonb))
    ON CONFLICT(id) DO UPDATE SET type=EXCLUDED.type,pack_id=EXCLUDED.pack_id,categorie_id=EXCLUDED.categorie_id,titre=EXCLUDED.titre,sous_titre=EXCLUDED.sous_titre,prix_centimes=EXCLUDED.prix_centimes,couleur=EXCLUDED.couleur,type_photo=EXCLUDED.type_photo,lien=EXCLUDED.lien,actif=EXCLUDED.actif,ordre=EXCLUDED.ordre,reglages_visuels=EXCLUDED.reglages_visuels;
    DELETE FROM public.bulle_photos WHERE bulle_id=identifiant;
    rang:=0;
    FOR photo IN SELECT value FROM jsonb_array_elements(b->'photos') LOOP
      chemin:=photo->>'chemin';
      IF chemin !~ '^[0-9a-f]{32}n?[jp]?$' THEN RAISE EXCEPTION 'Chemin photo invalide'; END IF;
      ext:=CASE right(chemin,1) WHEN 'j' THEN '.jpg' WHEN 'p' THEN '.png' ELSE '.webp' END;
      taille:=CASE WHEN chemin ~ '^[0-9a-f]{32}n' THEN '_1600' ELSE '_1400' END;
      IF NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='photos' AND name=chemin||taille||ext) THEN RAISE EXCEPTION 'Photo absente du stockage'; END IF;
      INSERT INTO public.bulle_photos(bulle_id,chemin,place,centre_x,centre_y,zoom,largeur,hauteur,ordre)
      VALUES(identifiant,chemin,photo->>'place',(photo->>'centre_x')::numeric,(photo->>'centre_y')::numeric,(photo->>'zoom')::numeric,(photo->>'largeur')::integer,(photo->>'hauteur')::integer,rang);
      rang:=rang+1;
    END LOOP;
  END LOOP;
  DELETE FROM public.bulles WHERE id=ANY(p_supprimees) AND type='promo';
  IF (SELECT count(*) FROM public.bulles b JOIN public.categories c ON c.id=b.categorie_id WHERE b.type='categorie' AND b.actif AND c.actif)>3 THEN RAISE EXCEPTION 'Trois catégories maximum'; END IF;
  RETURN 'ok';
END $f$;
REVOKE ALL ON FUNCTION public.accueil_enregistrer(uuid,jsonb,jsonb,uuid[]) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.accueil_enregistrer(uuid,jsonb,jsonb,uuid[]) TO service_role;