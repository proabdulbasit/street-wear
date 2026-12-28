CREATE TABLE public.compteur_commandes (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  origine text NOT NULL CHECK (origine ~ '^[0-9a-f]{64}$'),
  cree_le timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.compteur_commandes TO service_role;
REVOKE ALL ON public.compteur_commandes FROM anon, authenticated;
ALTER TABLE public.compteur_commandes ENABLE ROW LEVEL SECURITY;
CREATE INDEX compteur_commandes_origine_date_idx ON public.compteur_commandes(origine,cree_le);
CREATE INDEX compteur_commandes_date_idx ON public.compteur_commandes(cree_le);
COMMENT ON TABLE public.compteur_commandes IS 'Compteur de créations de commandes par empreinte de connexion ; aucun lien vers une commande.';
DO $$
DECLARE definition text;
BEGIN
  SELECT pg_get_functiondef('public.creer_commande(text,text,jsonb,jsonb,text)'::regprocedure) INTO definition;
  definition := replace(definition,
    'PERFORM pg_advisory_xact_lock(hashtextextended(p_cle, 0));',
    'DELETE FROM public.compteur_commandes WHERE cree_le < now() - interval ''24 hours''; PERFORM pg_advisory_xact_lock(hashtextextended(p_cle, 0));');
  definition := replace(definition,
    'FROM public.commandes c WHERE c.origine = p_origine',
    'FROM public.compteur_commandes c WHERE c.origine = p_origine');
  definition := replace(definition, 'total, message, origine)', 'total, message)');
  definition := replace(definition,
    'replace(p_message,''{numero}'',v_numero::text),p_origine)',
    'replace(p_message,''{numero}'',v_numero::text))');
  definition := replace(definition,
    'RETURN QUERY SELECT ''ok''::text,v_numero;',
    'INSERT INTO public.compteur_commandes(origine) VALUES(p_origine); RETURN QUERY SELECT ''ok''::text,v_numero;');
  EXECUTE definition;
END $$;
ALTER TABLE public.commandes DROP COLUMN origine;
CREATE EXTENSION IF NOT EXISTS pg_cron;
SELECT cron.schedule('nettoyage-compteur-commandes','17 * * * *', $$DELETE FROM public.compteur_commandes WHERE cree_le < now() - interval '24 hours'$$);
UPDATE public.textes SET
 fr='Trop de commandes d''affilée. Réessaie un peu plus tard.',
 fr_depart='Trop de commandes d''affilée. Réessaie un peu plus tard.',
 nl='Te veel bestellingen achter elkaar. Probeer het wat later opnieuw.',
 nl_depart='Te veel bestellingen achter elkaar. Probeer het wat later opnieuw.',
 en='Too many orders in a row. Try again a little later.',
 en_depart='Too many orders in a row. Try again a little later.'
WHERE cle='panier.trop_commandes';