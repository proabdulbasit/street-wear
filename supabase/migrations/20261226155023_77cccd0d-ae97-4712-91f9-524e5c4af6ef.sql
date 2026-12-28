ALTER TABLE public.packs ADD COLUMN IF NOT EXISTS reglages_barre jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.packs ADD CONSTRAINT packs_reglages_barre_check CHECK (jsonb_typeof(reglages_barre) = 'object' AND pg_column_size(reglages_barre) <= 4000);

CREATE OR REPLACE FUNCTION public.barres_enregistrer(p_admin uuid, p_barres jsonb)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE b jsonb; r jsonb; k text; n numeric; bornes jsonb := '{"tailleNom":[11,16],"taillePhrase":[10,14],"tailleRonds":[26,40],"arrondi":[0,30],"hauteur":[52,80]}'::jsonb;
BEGIN
  IF p_admin IS NULL OR NOT EXISTS(SELECT 1 FROM public.admins WHERE user_id = p_admin) THEN RETURN 'interdit'; END IF;
  IF jsonb_typeof(p_barres) <> 'array' OR jsonb_array_length(p_barres) > 100 THEN RETURN 'invalide'; END IF;
  -- 1. Tout vérifier avant d'écrire quoi que ce soit.
  FOR b IN SELECT * FROM jsonb_array_elements(p_barres) LOOP
    r := b->'reglages';
    IF jsonb_typeof(b) <> 'object' OR jsonb_typeof(r) <> 'object' THEN RETURN 'invalide'; END IF;
    IF coalesce(b->>'id','') !~ '^[0-9a-f-]{36}$' OR NOT EXISTS(SELECT 1 FROM public.packs WHERE id = (b->>'id')::uuid) THEN RETURN 'invalide'; END IF;
    IF char_length(btrim(coalesce(b->>'nom',''))) NOT BETWEEN 1 AND 30 THEN RETURN 'invalide'; END IF;
    IF coalesce(b->>'prix_centimes','') !~ '^[0-9]{1,8}$' OR coalesce(b->>'ordre','') !~ '^[0-9]{1,6}$' THEN RETURN 'invalide'; END IF;
    IF jsonb_typeof(b->'afficher_panier') <> 'boolean' THEN RETURN 'invalide'; END IF;
    IF EXISTS(SELECT 1 FROM jsonb_object_keys(r) c WHERE c NOT IN ('fond','texte','accent','vide','tailleNom','taillePhrase','tailleRonds','arrondi','hauteur','photo','ajouter','gagne')) THEN RETURN 'invalide'; END IF;
    FOREACH k IN ARRAY ARRAY['fond','texte','accent','vide'] LOOP
      IF r ? k AND (jsonb_typeof(r->k) <> 'string' OR (r->>k) !~ '^#[0-9a-fA-F]{6}$') THEN RETURN 'invalide'; END IF;
    END LOOP;
    FOR k IN SELECT jsonb_object_keys(bornes) LOOP
      IF r ? k THEN
        IF jsonb_typeof(r->k) <> 'number' THEN RETURN 'invalide'; END IF;
        n := (r->>k)::numeric;
        IF n < (bornes->k->>0)::numeric OR n > (bornes->k->>1)::numeric THEN RETURN 'invalide'; END IF;
      END IF;
    END LOOP;
    IF r ? 'photo' AND (jsonb_typeof(r->'photo') <> 'string' OR (r->>'photo') !~ '^[0-9a-f]{32}n?[jp]?$') THEN RETURN 'invalide'; END IF;
    FOREACH k IN ARRAY ARRAY['ajouter','gagne'] LOOP
      IF r ? k AND (jsonb_typeof(r->k) <> 'object'
        OR EXISTS(SELECT 1 FROM jsonb_each(r->k) e WHERE e.key NOT IN ('fr','nl','en') OR jsonb_typeof(e.value) <> 'string' OR char_length(e.value #>> '{}') > 60)) THEN RETURN 'invalide'; END IF;
    END LOOP;
  END LOOP;
  -- 2. Écrire.
  FOR b IN SELECT * FROM jsonb_array_elements(p_barres) LOOP
    UPDATE public.packs SET nom = btrim(b->>'nom'), prix_centimes = (b->>'prix_centimes')::integer,
      afficher_panier = (b->>'afficher_panier')::boolean, ordre = (b->>'ordre')::integer, reglages_barre = b->'reglages'
    WHERE id = (b->>'id')::uuid;
  END LOOP;
  RETURN 'ok';
END $$;

REVOKE ALL ON FUNCTION public.barres_enregistrer(uuid, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.barres_enregistrer(uuid, jsonb) TO service_role;