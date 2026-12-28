CREATE OR REPLACE FUNCTION interne.barre_reglages_valides(r jsonb) RETURNS boolean LANGUAGE plpgsql IMMUTABLE SET search_path=public AS $$ DECLARE k text; n numeric; bornes jsonb:='{"tailleNom":[11,17],"taillePhrase":[10,15],"tailleRonds":[26,40],"arrondi":[0,30],"hauteur":[52,84],"ordre":[0,999999]}'::jsonb; BEGIN
IF r IS NULL OR jsonb_typeof(r)<>'object' OR octet_length(r::text)>4000 THEN RETURN false; END IF;
IF EXISTS(SELECT 1 FROM jsonb_object_keys(r) c WHERE c NOT IN ('fond','texte','accent','vide','tailleNom','taillePhrase','tailleRonds','arrondi','hauteur','photo','ajouter','gagne','meilleur','nom','disposition','visible','ordre')) THEN RETURN false; END IF;
FOREACH k IN ARRAY ARRAY['fond','texte','accent','vide'] LOOP IF r?k AND (jsonb_typeof(r->k)<>'string' OR (r->>k)!~'^#[0-9a-fA-F]{6}$') THEN RETURN false; END IF; END LOOP;
FOR k IN SELECT jsonb_object_keys(bornes) LOOP IF r?k THEN IF jsonb_typeof(r->k)<>'number' THEN RETURN false; END IF; n:=(r->>k)::numeric; IF n<(bornes->k->>0)::numeric OR n>(bornes->k->>1)::numeric THEN RETURN false; END IF; END IF; END LOOP;
IF r?'visible' AND jsonb_typeof(r->'visible')<>'boolean' THEN RETURN false; END IF;
IF r?'disposition' AND coalesce(r->>'disposition','') NOT IN ('droite','gauche','dessous') THEN RETURN false; END IF;
IF r?'photo' AND (jsonb_typeof(r->'photo')<>'string' OR (r->>'photo')!~'^[0-9a-f]{32}n?[jp]?$') THEN RETURN false; END IF;
FOREACH k IN ARRAY ARRAY['ajouter','gagne','meilleur','nom'] LOOP IF r?k THEN
IF jsonb_typeof(r->k)<>'object' THEN RETURN false; END IF;
IF EXISTS(SELECT 1 FROM jsonb_each(r->k) e WHERE e.key NOT IN ('fr','nl','en') OR jsonb_typeof(e.value)<>'string' OR char_length(e.value#>>'{}')>CASE WHEN k='nom' THEN 30 ELSE 120 END) THEN RETURN false; END IF;
END IF; END LOOP; RETURN true; END $$;
CREATE OR REPLACE FUNCTION public.barres_reglages_enregistrer(p_admin uuid,p_barres jsonb) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE b jsonb; BEGIN
IF p_admin IS NULL OR NOT EXISTS(SELECT 1 FROM public.admins WHERE user_id=p_admin) THEN RETURN 'interdit'; END IF;
IF coalesce(jsonb_typeof(p_barres),'')<>'array' OR jsonb_array_length(p_barres) NOT BETWEEN 1 AND 100 THEN RETURN 'invalide'; END IF;
FOR b IN SELECT * FROM jsonb_array_elements(p_barres) LOOP
IF coalesce(b->>'id','')!~'^[0-9a-f-]{36}$' OR NOT interne.barre_reglages_valides(b->'reglages') THEN RETURN 'invalide'; END IF;
IF NOT EXISTS(SELECT 1 FROM public.packs WHERE id=(b->>'id')::uuid) THEN RETURN 'invalide'; END IF;
IF EXISTS(SELECT 1 FROM jsonb_each_text(coalesce(b->'reglages'->'ajouter','{}')) e WHERE btrim(e.value)<>'' AND position('{articles}' in e.value)=0) OR EXISTS(SELECT 1 FROM jsonb_each_text(coalesce(b->'reglages'->'gagne','{}')) e WHERE btrim(e.value)<>'' AND position('{montant}' in e.value)=0 AND position('{prix}' in e.value)=0) THEN RETURN 'invalide'; END IF;
END LOOP;
IF EXISTS(SELECT 1 FROM jsonb_array_elements(p_barres) b GROUP BY b->>'id' HAVING count(*)>1) THEN RETURN 'invalide'; END IF;
UPDATE public.packs p SET reglages_barre=b.value->'reglages' FROM jsonb_array_elements(p_barres) b WHERE p.id=(b.value->>'id')::uuid;
RETURN 'ok'; END $$;
REVOKE ALL ON FUNCTION interne.barre_reglages_valides(jsonb),public.barres_reglages_enregistrer(uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.barres_reglages_enregistrer(uuid,jsonb) TO service_role;