DO $migration$
DECLARE
  definition text;
BEGIN
  SELECT pg_get_functiondef(
    'public.produit_enregistrer(uuid,uuid,jsonb,jsonb,jsonb,boolean)'::regprocedure
  ) INTO definition;

  IF strpos(definition, '^[0-9a-f]{32}n?$') = 0 THEN
    RAISE EXCEPTION 'Validation photo inattendue : migration arrêtée';
  END IF;

  EXECUTE replace(
    definition,
    '^[0-9a-f]{32}n?$',
    '^[0-9a-f]{32}n?[jp]?$'
  );
END
$migration$;