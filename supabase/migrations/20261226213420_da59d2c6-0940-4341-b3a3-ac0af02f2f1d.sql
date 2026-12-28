DO $$
DECLARE
  d text;
  s text;
BEGIN
  d := pg_get_functiondef('public.produit_enregistrer(uuid,uuid,jsonb,jsonb,jsonb,boolean)'::regprocedure);
  s := replace(d, 'char_length(v_nom) NOT BETWEEN 1 AND 101', 'char_length(v_nom) NOT BETWEEN 1 AND 160');
  IF s = d THEN
    RAISE EXCEPTION 'Validation du nom de produit inattendue';
  END IF;
  EXECUTE s;
END;
$$;
ALTER TABLE public.produits DROP CONSTRAINT produits_nom_check;
ALTER TABLE public.produits ADD CONSTRAINT produits_nom_check CHECK (char_length(nom) BETWEEN 1 AND 160);