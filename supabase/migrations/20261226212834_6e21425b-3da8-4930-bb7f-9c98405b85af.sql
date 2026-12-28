DO $m$
DECLARE
  d text;
  v text;
BEGIN
  SELECT pg_get_functiondef('public.commande_modifier(uuid,uuid,integer,jsonb,jsonb)'::regprocedure) INTO d;
  v := replace(d, 'x.taille = ANY (c.tailles)', 'x.taille = ANY (COALESCE(p.tailles,c.tailles))');
  v := replace(v, 'char_length(x.taille) BETWEEN 1 AND 10', 'char_length(x.taille) BETWEEN 1 AND 12');
  IF v = d THEN
    RAISE EXCEPTION 'Validation des tailles inattendue';
  END IF;
  EXECUTE v;
END
$m$;

ALTER TABLE public.reglages DROP CONSTRAINT IF EXISTS reglages_texte_fermeture_check;
ALTER TABLE public.reglages
  ADD CONSTRAINT reglages_texte_fermeture_check CHECK (char_length(texte_fermeture) <= 2000),
  ADD CONSTRAINT reglages_texte_fermeture_nl_longueur CHECK (char_length(texte_fermeture_nl) <= 2000),
  ADD CONSTRAINT reglages_texte_fermeture_en_longueur CHECK (char_length(texte_fermeture_en) <= 2000);