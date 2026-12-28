CREATE OR REPLACE FUNCTION public.essai_code_promo(p_origine text, p_code text)
RETURNS TABLE (etat text, code text, type text, valeur integer, cumul_pack boolean)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_origine integer;
  v_site integer;
  v_code public.codes_promo%ROWTYPE;
BEGIN
  -- Les essais de plus de 24 heures sont effacés.
  DELETE FROM public.essais_code e WHERE e.cree_le < now() - interval '24 hours';
  SELECT count(*) FILTER (WHERE e.origine = p_origine), count(*)
    INTO v_origine, v_site
    FROM public.essais_code e
    WHERE e.cree_le > now() - interval '15 minutes';
  IF v_origine >= 8 OR v_site >= 200 THEN
    RETURN QUERY SELECT 'trop'::text, NULL::text, NULL::text, NULL::integer, NULL::boolean;
    RETURN;
  END IF;
  SELECT cp.* INTO v_code
    FROM public.codes_promo cp
    WHERE cp.code = upper(btrim(p_code))
      AND cp.actif
      AND (cp.fin IS NULL OR cp.fin > now())
      AND (cp.max_utilisations IS NULL OR cp.utilisations < cp.max_utilisations);
  IF NOT FOUND THEN
    -- Seuls les codes faux comptent.
    INSERT INTO public.essais_code (origine) VALUES (p_origine);
    RETURN QUERY SELECT 'inconnu'::text, NULL::text, NULL::text, NULL::integer, NULL::boolean;
    RETURN;
  END IF;
  RETURN QUERY SELECT 'ok'::text, v_code.code, v_code.type, v_code.valeur, v_code.cumul_pack;
END $$;
REVOKE EXECUTE ON FUNCTION public.essai_code_promo(text, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.essai_code_promo(text, text) TO service_role;